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

useLocal('gate-live-guards', {
	as: admin,
	env: { MAIA_COMMIT: COMMIT, MAIA_BUNDLE: BUNDLE }
});
let setForge: (f: Forge | null) => void = () => {};
let live: typeof import('../api/ops/live-guards');
let rules: typeof import('../api/rulesets');
let nextHealth: Response | null = null;

const statement = (digest: string, commit: string, branch: 'next' | 'live') => ({
	subject: [{ name: 'index.mjs', digest: { sha256: digest } }],
	predicate: {
		buildDefinition: {
			externalParameters: {
				workflow: {
					ref: `refs/heads/${branch}`,
					repository: 'https://github.com/MaiaCityCoop/maia.city',
					path: '.github/workflows/deploy.yml'
				}
			},
			resolvedDependencies: [{ digest: { gitCommit: commit } }]
		}
	}
});

const forge = (over: Partial<Forge>) => recordingForge(over).forge;
const inspect = () => live.inspectGuards({ bundle: BUNDLE, commit: COMMIT });

const goodAttestations = async (digest: string) =>
	digest === BUNDLE
		? [statement(BUNDLE, COMMIT, 'live')]
		: digest === NEXT_BUNDLE
			? [statement(NEXT_BUNDLE, NEXT_COMMIT, 'next')]
			: [];

const errors: string[] = [];
const warnings: string[] = [];

beforeAll(async () => {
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

test('a bundle no deploy on its branch attested for its commit is an alarm', async () => {
	nextHealth = Response.json({ commit: NEXT_COMMIT, bundle: NEXT_BUNDLE });
	setForge(
		forge({
			rulesets: async () => rules.wanted(),
			// live's bundle attested for another commit; next's not at all.
			attestations: async (d) => (d === BUNDLE ? [statement(BUNDLE, 'f'.repeat(40), 'live')] : [])
		})
	);
	const done = await inspect();
	expect(done.unproven).toBe(2);
	expect(alarmed(`but live says ${COMMIT}`)).toBe(true);
	expect(alarmed(`no attestation for next's bundle sha256:${NEXT_BUNDLE}`)).toBe(true);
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
	expect(prov).toMatch(/import \{[^}]*\bverify\b[^}]*\} from '\.\.\/api\/provenance'/);
	for (const src of [script, prov]) {
		expect(src).not.toMatch(/function (drift|checksRuleset|verify)\b/);
		expect(src).not.toMatch(/export \* from/);
	}
	expect(typeof rules.drift).toBe('function');
});
