import { afterAll, afterEach, beforeAll, expect, mock, spyOn, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { readFileSync } from 'node:fs';
import type { Forge } from '../api/forge';
import type { User } from '../api/identity';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-guard', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const COMMIT = 'c'.repeat(40);
const NEXT_COMMIT = 'd'.repeat(40);
const BUNDLE = 'b'.repeat(64);
const NEXT_BUNDLE = 'e'.repeat(64);

const { ctx, sql } = useLocal('gate-live-guards', {
	as: admin,
	env: { MAIA_COMMIT: COMMIT, MAIA_BUNDLE: BUNDLE }
});
let setForge: (f: Forge | null) => void = () => {};
let live: typeof import('../api/ops/live-guards');
let rules: typeof import('../api/rulesets');
let nextHealth: Response | null = null;

const ARCHIVE = 'a'.repeat(64),
	NEXT_ARCHIVE = 'e'.repeat(63) + 'a',
	RUNNER = '1'.repeat(40);
async function stage(candidate: string, bundle: string, archive: string, live: boolean) {
	const [{ id }] = await sql(
		`insert into delivery.snapshot(base,policy,members,candidate,manifest,run_id,attempt,runner_sha,artifact,proof,state)
 values ($1,$2,'{1}',$1,$2,$4,'1',$3,$2,$2,'green') returning id`,
		[candidate, archive, RUNNER, live ? '3' : '4']
	);
	await sql(
		`insert into delivery.release(snapshot,staged,consent,receipt,observed,signed_at)
 values ($1,$2,$2,$3,$3,case when $3::delivery.digest is not null then now() end)`,
		[id, archive, live ? archive : null]
	);
	await sql(
		`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details)
 values ($1,$2,$3,$3,$3,$4,$5,'1',$3,jsonb_build_object('bundle',$6::text))`,
		[id, candidate, archive, RUNNER, live ? '5' : '6', bundle]
	);
}
const statement = (digest: string, commit: string) => ({
	subject: [{ name: 'release.tar', digest: { sha256: digest } }],
	predicate: {
		buildDefinition: {
			externalParameters: {
				workflow: {
					ref: 'refs/heads/main',
					repository: 'https://github.com/MaiaCityCoop/maia.city',
					path: '.github/workflows/verify-snapshot.yml'
				}
			},
			resolvedDependencies: [{ digest: { gitCommit: commit } }]
		}
	}
});

const forge = (over: Partial<Forge>) => recordingForge(over).forge;
const inspect = () => live.inspectGuards(ctx, { bundle: BUNDLE, commit: COMMIT });

const goodAttestations = async (digest: string) =>
	digest === ARCHIVE
		? [statement(ARCHIVE, RUNNER)]
		: digest === NEXT_ARCHIVE
			? [statement(NEXT_ARCHIVE, RUNNER)]
			: [];

const errors: string[] = [];
const warnings: string[] = [];

beforeAll(async () => {
	await stage(COMMIT, BUNDLE, ARCHIVE, true);
	await stage(NEXT_COMMIT, NEXT_BUNDLE, NEXT_ARCHIVE, false);
	// No network in a gate: next's /health is answered here, anything else is refused.
	useNetwork(async (url) => {
		if (url.pathname.endsWith('/health'))
			return nextHealth?.clone() ?? new Response('', { status: 503 });
		throw new Error(`no network in this gate: ${url.href}`);
	});
	({ setForge } = await import('../api/forge'));
	live = await import('../api/ops/live-guards');
	rules = await import('../api/rulesets');
	spyOn(console, 'error').mockImplementation((line: string) => void errors.push(String(line)));
	spyOn(console, 'warn').mockImplementation((line: string) => void warnings.push(String(line)));
});
afterEach(() => {
	setForge(null);
	nextHealth = null;
	errors.length = 0;
	warnings.length = 0;
});
afterAll(() => {
	useNetwork(null);
	mock.restore();
});

const alarmed = (s: string) => errors.some((e) => e.includes(s));

test("live carries the repository's branch rules, exactly as the files say", async () => {
	const { desired } = await import('../scripts/rulesets');
	const files = desired();
	expect(
		rules
			.wanted()
			.map((r) => r.name)
			.sort()
	).toEqual(files.map((r) => r.name).sort());
	expect(rules.drift(files, rules.wanted())).toEqual([]);
	expect(rules.drift(rules.wanted(), files)).toEqual([]);
});

test('GitHub matching the rules, and attested bundles: the pass raises nothing', async () => {
	nextHealth = Response.json({ commit: NEXT_COMMIT, bundle: NEXT_BUNDLE });
	setForge(forge({ rulesets: async () => rules.wanted(), attestations: goodAttestations }));
	const done = await inspect();
	expect([done.drift, done.unproven]).toEqual([0, 0]);
	expect(errors).toEqual([]);
});

test('a ruleset changed on GitHub by hand is an alarm naming the difference', async () => {
	const edited = rules
		.wanted()
		.map((r) => (r.name === 'checks: live' ? { ...r, enforcement: 'disabled' } : r));
	setForge(
		forge({
			rulesets: async () => [...edited, { ...rules.wanted()[0]!, name: 'made by hand' }],
			attestations: goodAttestations
		})
	);
	const done = await inspect();
	expect(done.drift).toBe(2);
	expect(alarmed('checks: live: enforcement is')).toBe(true);
	expect(alarmed('made by hand: on GitHub but in no file')).toBe(true);
});

test('a missing archive attestation or wrong runner raises an alarm', async () => {
	nextHealth = Response.json({ commit: NEXT_COMMIT, bundle: NEXT_BUNDLE });
	setForge(
		forge({
			rulesets: async () => rules.wanted(),
			// live's bundle attested for another commit; next's not at all.
			attestations: async (d) => (d === ARCHIVE ? [statement(ARCHIVE, 'f'.repeat(40))] : [])
		})
	);
	const done = await inspect();
	expect(done.unproven).toBe(2);
	expect(alarmed(`expected runner ${RUNNER}`)).toBe(true);
	expect(alarmed(`no attestation for next's archive sha256:${NEXT_ARCHIVE}`)).toBe(true);
});

test('a staged but unsigned release cannot explain live health', async () => {
	setForge(forge({ rulesets: async () => rules.wanted(), attestations: goodAttestations }));
	const done = await live.inspectGuards(ctx, { commit: NEXT_COMMIT, bundle: NEXT_BUNDLE });
	expect(done.unproven).toBe(1);
	expect(alarmed('live health differs')).toBe(true);
});

test('a refused read or a silent next is a warning, never drift', async () => {
	setForge(
		forge({
			rulesets: async () => {
				throw new Error('github /repos/o/r/rulesets: 403');
			},
			attestations: async () => {
				throw new Error('github /repos/o/r/attestations: 500');
			}
		})
	);
	const done = await inspect();
	expect(done).toEqual({ drift: null, unproven: 0, unchecked: 3 });
	expect(errors.some((e) => e.includes('guard.alarm'))).toBe(false);
	expect(warnings.some((w) => w.includes('rulesets'))).toBe(true);
	expect(warnings.some((w) => w.includes('provenance'))).toBe(true);
});

test('the scripts and live share one copy of the rules', () => {
	// I-318: the scripts import the rules from api/ and keep no copy, nor re-export them.
	const script = readFileSync('scripts/rulesets.ts', 'utf8');
	const prov = readFileSync('scripts/provenance.ts', 'utf8');
	expect(script).toMatch(/import \{[^}]*\bdrift\b[^}]*\} from '\.\.\/api\/rulesets'/);
	expect(prov).toContain("import { REPOSITORY, snapshotWorkflow } from '../api/urls'");
	for (const src of [script, prov]) {
		expect(src).not.toMatch(/function (drift|checksRuleset|verify)\b/);
		expect(src).not.toMatch(/export \* from/);
	}
	expect(typeof rules.drift).toBe('function');
});
