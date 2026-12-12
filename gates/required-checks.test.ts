// G (I-213) Every required check has a producer, and one list says which. 2026-12-09: an agent
// required 'maia judge' on next and live by hand; nothing posts it there, so every release to
// live sat blocked for 40 minutes with auto-merge on and nobody told. Now api/checks.ts is the one
// list of required checks (name, the App that posts it, the branches it guards); the judge's names,
// the branch rules (.github/rulesets/checks-*.json, generated from it), the reconcile pass and this
// gate all read it. Each check is proved to be posted on every branch that requires it and is
// pinned to its App, so no status from another token can stand in for it. Live requires
// 'maia release', posted only when a person signs the release with their passkey. A promotion
// that still cannot merge after 10 minutes turns the reconcile pass red, naming the check it
// lacks; a ruleset on GitHub that differs from the files does too.
import { afterAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { CHECK, type CheckKey } from '../api/checks';
import type { User } from '../api/identity';
import { reconcile, type Facts } from '../api/reconcile';
import { checksOf, drift, generated, type Ruleset } from '../api/rulesets';
import { desired } from '../scripts/rulesets';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const read = (f: string) => readFileSync(f, 'utf8');
const MAIA = CHECK.judge.app;

/** The source that shows each check is posted where api/checks.ts says, on that check's PR heads. */
const PROOF: Record<CheckKey, () => boolean> = {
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
		read('api/ops/ci-pass.ts').includes('CI_CHECK_NAME'),
	// Posted on the signed next commit when a person signs (tested end to end below).
	release: () =>
		read('api/forge.ts').includes('RELEASE_CHECK_NAME = CHECK.release.name') &&
		/recordSigning\(t, r\)/.test(read('api/ops/release.ts')) &&
		/function recordSigning[\s\S]*await enqueue\([\s\S]*write: releaseCheck\(/.test(
			read('api/ops/release.ts')
		)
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

test('every check the branch rules require is posted on that branch, by the app it is pinned to', () => {
	for (const [key, proof] of Object.entries(PROOF)) expect(proof(), key).toBe(true);
	const sets = desired();
	expect(violations(sets)).toEqual([]);
	// The rules are generated from api/checks.ts: a file edited by hand fails here.
	for (const g of generated())
		expect(JSON.parse(read(`.github/rulesets/${g.file}`)), g.file).toEqual(JSON.parse(g.text));
	expect(sets.map((r) => r.file).sort()).toEqual(
		[...generated().map((g) => g.file), 'protected.json'].sort()
	);
	expect(checksOf(sets.find((r) => r.file === 'protected.json')!)).toEqual([]);
	// The judge guards main; a person's signature guards live; next carries what main passed.
	expect(required(sets, 'main').sort()).toEqual(['ci', 'gates / gates', 'maia judge']);
	expect(required(sets, 'live').sort()).toEqual(['maia ci', 'maia release']);
	expect(required(sets, 'next')).toEqual(['maia ci']);
	// No App or agent may skip a rule; only the admin role, through a PR. Nobody skips the checks
	// on next and live: they move by promotion alone.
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

test('a promotion that cannot merge for 10 minutes is an alarm naming the check it lacks', () => {
	const now = Date.UTC(2026, 11, 9, 13, 30);
	const pr = (n: number, state: string, mins: number, passed: string[]) => ({
		number: n,
		sha: `s${n}`,
		at: now - mins * 60_000,
		opened: now - mins * 60_000,
		base: 'live',
		head: `promote/live-s${n}`,
		state,
		passed
	});
	const facts: Facts = {
		now,
		branches: [],
		prs: [
			pr(483, 'BLOCKED', 26, ['maia ci']),
			pr(490, 'BLOCKED', 3, ['maia ci']),
			pr(491, 'CLEAN', 20, ['maia ci', 'maia release'])
		],
		runs: [],
		served: []
	};
	const actions = reconcile(facts, {
		graceMs: 0,
		hungMs: 1,
		required: { live: ['maia ci', 'maia release'] }
	});
	expect(actions.filter((a) => a.do === 'alarm')).toEqual([
		{ do: 'alarm', pr: 483, base: 'live', minutes: 26, missing: ['maia release'] }
	]);
	expect(actions).toContainEqual({ do: 'promote', to: 'live', sha: 's491' });
});

// --- The signed release check, end to end on a local API -------------------------------------

const person: User = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };
const { forge, posted } = recordingForge();
const { run, sql } = useLocal('required-checks', { as: person, forge });

afterAll(async () => {
	(await import('../api/forge')).setForge(null);
});

test("live's 'maia release' is posted on the signed next commit, and can be posted again", async () => {
	const { postReleaseCheck } = await import('../api/ops/release');
	const sha = 'a'.repeat(40);
	// I-249: the check goes through live's outbox, so the context carries live's database.
	const { contextFor } = await import('../api/ops');
	await postReleaseCheck(contextFor(person), {
		seq: '7',
		next_sha: sha,
		digest: 'd1',
		signer: 'Sam'
	});
	expect(posted.at(-1)).toMatchObject({
		sha,
		name: 'maia release',
		conclusion: 'success',
		title: 'Signed by Sam (R-7)'
	});
	await expect(run('release.recheck', {}, person)).rejects.toThrow(/no_signed_release/);
	const next = 'b'.repeat(40);
	await sql(
		`INSERT INTO release (id, next_sha, intents, digest, state, signed_by, signer_name, signed_at)
		 VALUES ($1, $2, '{}', 'd2', 'signed', 'u-sam', 'Sam', now())`,
		[crypto.randomUUID(), next]
	);
	const again = await run('release.recheck', {}, person);
	expect(again.next_sha).toBe(next);
	expect(posted.at(-1)).toMatchObject({ sha: next, name: 'maia release', conclusion: 'success' });
});
