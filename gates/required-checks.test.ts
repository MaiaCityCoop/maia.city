// Required checks stay pinned. Retired release branches remain locked.
// Snapshot signatures authorize an exact staged artifact in Live only.
import { afterAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { CHECK, type CheckKey } from '../api/checks';
import type { User } from '../api/identity';
import { checksOf, drift, generated, type Ruleset } from '../api/rulesets';
import { desired } from '../scripts/rulesets';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const read = (f: string) => readFileSync(f, 'utf8');
const MAIA = CHECK.judge.app;

/** The source that shows each check is posted where api/checks.ts says, on that check's PR heads. */
const PROOF: Record<Exclude<CheckKey, 'release'>, () => boolean> = {
	gates: () =>
		/pull_request:\s*\n\s*branches: \[main\]/.test(read('.github/workflows/gates.yml')) &&
		/\n {2}gates:\n {4}uses: MaiaCityCoop\/maia\.city\/\.github\/workflows\/gate-runner\.yml@main/.test(
			read('.github/workflows/gates.yml')
		) &&
		/\n {4}name: gates\n/.test(read('.github/workflows/gate-runner.yml')),
	ci: () =>
		/pull_request:\s*\n\s*branches: \[main\]/.test(read('.github/workflows/ci.yml')) &&
		/\n {2}ci:\n(?! {4}name:)/.test(read('.github/workflows/ci.yml')),
	// The judge ends each PR's gate run with it (gate.finish); only PRs into main run the gates.
	judge: () =>
		read('api/forge.ts').includes('CHECK_NAME = CHECK.judge.name') &&
		/name: CHECK_NAME/.test(read('api/ops/judge-check.ts') + read('api/ops/ci.ts')),
	// Posted on next's head when CI passed its tree on main; a live promotion's head is that commit.
	carried: () =>
		read('api/forge.ts').includes('CI_CHECK_NAME = CHECK.carried.name') &&
		read('api/ops/ci-pass.ts').includes('CI_CHECK_NAME')
};

/** What is wrong with a set of rulesets, one line each; empty when every check has a producer. */
function violations(sets: Pick<Ruleset, 'name' | 'rules' | 'conditions'>[]): string[] {
	const out: string[] = [];
	for (const r of sets)
		for (const ref of r.conditions.ref_name.include) {
			const branch = ref.replace('refs/heads/', '');
			for (const c of checksOf(r)) {
				const p = Object.values(CHECK).find((k) => k.name === c.context);
				if (!p) out.push(`${r.name}: '${c.context}' is not in api/checks.ts`);
				else if (!(p.on as readonly string[]).includes(branch))
					out.push(`${r.name}: '${c.context}' is required on ${branch} but posted only on ${p.on}`);
				else if (c.integration_id !== p.app)
					out.push(`${r.name}: '${c.context}' is not pinned to app ${p.app}`);
			}
		}
	return out;
}

const required = (sets: Ruleset[], branch: string) =>
	sets
		.filter((r) => r.conditions.ref_name.include.includes(`refs/heads/${branch}`))
		.flatMap((r) => checksOf(r).map((c) => c.context));

test('required checks remain pinned to their App, with the retired release branch locked', () => {
	for (const [key, proof] of Object.entries(PROOF)) expect(proof(), key).toBe(true);
	const sets = desired();
	expect(CHECK.release).toEqual({ name: 'maia release', app: 6094862, on: ['live'] });
	expect(Object.keys(CHECK).sort()).toEqual([...Object.keys(PROOF), 'release'].sort());
	expect(violations(sets)).toEqual([]);
	// The rules are generated from api/checks.ts: a file edited by hand fails here.
	for (const g of generated())
		expect(JSON.parse(read(`.github/rulesets/${g.file}`)), g.file).toEqual(JSON.parse(g.text));
	expect(sets.map((r) => r.file).sort()).toEqual(
		[...generated().map((g) => g.file), 'protected.json'].sort()
	);
	expect(checksOf(sets.find((r) => r.file === 'protected.json')!)).toEqual([]);
	// Snapshot approval cannot satisfy the legacy release check.
	expect(required(sets, 'main').sort()).toEqual(['ci', 'gates / gates', 'maia judge']);
	expect(required(sets, 'live').sort()).toEqual(['maia ci', 'maia release']);
	expect(required(sets, 'next')).toEqual(['maia ci']);
	// No App or agent may skip a rule; only the admin role, through a PR. Nobody skips the checks
	// on next and live.
	for (const r of sets) {
		for (const b of r.bypass_actors)
			expect([b.actor_type, b.bypass_mode]).toEqual(['RepositoryRole', 'pull_request']);
		if (checksOf(r).length && !r.conditions.ref_name.include.includes('refs/heads/main'))
			expect(r.bypass_actors).toEqual([]);
	}
});

test("planted: today's rule, 'maia judge' required on next and live, is caught", () => {
	const planted = {
		name: 'Maia CI',
		conditions: { ref_name: { include: ['refs/heads/next', 'refs/heads/live'], exclude: [] } },
		rules: [
			{
				type: 'required_status_checks',
				parameters: {
					required_status_checks: [
						{ context: 'maia ci', integration_id: MAIA },
						{ context: 'maia judge' }
					]
				}
			}
		]
	};
	expect(violations([planted])).toEqual([
		"Maia CI: 'maia judge' is required on next but posted only on main",
		"Maia CI: 'maia judge' is required on live but posted only on main"
	]);
	const unpinned = {
		...planted,
		rules: [
			{
				type: 'required_status_checks',
				parameters: { required_status_checks: [{ context: 'maia ci' }] }
			}
		]
	};
	expect(violations([unpinned])).toEqual([
		"Maia CI: 'maia ci' is not pinned to app 6094862",
		"Maia CI: 'maia ci' is not pinned to app 6094862"
	]);
});

test('a ruleset changed on GitHub by hand is drift, named; the files match themselves', () => {
	const want = desired();
	expect(drift(want, want)).toEqual([]);
	const edited = structuredClone(want).map((r) =>
		r.name === 'checks: live'
			? {
					...r,
					rules: [
						...r.rules.filter((x) => x.type !== 'required_status_checks'),
						{
							type: 'required_status_checks',
							parameters: {
								required_status_checks: [
									{ context: 'maia ci', integration_id: MAIA },
									{ context: 'maia judge' }
								]
							}
						}
					]
				}
			: r
	);
	const extra = { ...want[0]!, name: 'made by hand' };
	const found = drift(want, [...edited.filter((r) => r.name !== 'checks: next'), extra]);
	expect(found).toContain('checks: next: missing on GitHub');
	expect(
		found.some((d) => d.startsWith('checks: live: rules is') && d.includes('maia judge@any'))
	).toBe(true);
	expect(found).toContain('made by hand: on GitHub but in no file under .github/rulesets');
});

const person: User = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };
const { forge, posted } = recordingForge();
const { run, sql } = useLocal('required-checks', { as: person, forge });

afterAll(async () => {
	(await import('../api/forge')).setForge(null);
});

test('a signed branch release cannot mint a check, become a snapshot receipt or permit a deployment', async () => {
	const sha = 'b'.repeat(40);
	const { runSystem } = await import('../api/ops');
	await expect(run('release.status', { sha }, person)).rejects.toThrow('forbidden');
	await sql(
		`INSERT INTO release(id,next_sha,intents,digest,state,signed_by,signer_name,signed_at)
 VALUES ($1,$2,'{}','d2','signed','u-sam','Sam',now())`,
		[crypto.randomUUID(), sha]
	);
	await expect(run('release.recheck', {}, person)).rejects.toThrow('unknown_op');
	expect(await runSystem('release', 'release.status', { sha })).toEqual({});
	expect(await sql("select kind from forge_outbox where adapter='github'")).toEqual([]);
	expect(posted).toEqual([]);
	const policy = '3'.repeat(64),
		manifest = '4'.repeat(64),
		bundle = '5'.repeat(64),
		evidence = '6'.repeat(64);
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [
		'a'.repeat(40),
		policy
	]);
	await sql('select delivery.admit($1,$2,$3)', [crypto.randomUUID(), sha, manifest]);
	const [{ id }] = await sql('select id::text from delivery.take()');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [id, sha, manifest]);
	const { dispatchSnapshot } = await import('../api/ops/snapshot');
	expect(
		await dispatchSnapshot(
			(await import('../api/ops')).contextFor(person).db.pool,
			id,
			forge.dispatch!
		)
	).toBe(true);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		id,
		sha,
		manifest,
		evidence,
		bundle,
		JSON.stringify({ [policy]: true }),
		JSON.stringify([{ key: policy, value: 1 }])
	]);
	await sql('select delivery.stage($1,$2,$3)', [id, bundle, evidence]);
	await expect(
		sql('select delivery.observe($1,$2,$3,$4)', [id, sha, bundle, evidence])
	).rejects.toThrow('unexpected deployment');
	await expect(
		sql('select delivery.authorize($1,$2,$3)', [id, manifest, evidence])
	).rejects.toThrow('consent mismatch');
	expect(await runSystem('release', 'release.status', { sha })).toEqual({});
	expect(await sql('select receipt,observed from delivery.release')).toEqual([
		{ receipt: null, observed: null }
	]);
	expect(posted).toEqual([]);
});
