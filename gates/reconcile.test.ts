// I-60: the pipeline heals itself. The pipeline is edge-triggered, so a lost GitHub event is never
// retried (2026-12-07, about 19:29 UTC: merges started no workflows, next kept serving the old
// commit, four PRs had no checks). A scheduled reconcile compares what should be true with what
// is, and starts what is missing:
// - main, next and live each have their runs for their head (main: ci and gates; next, live:
//   gates); a missing one is dispatched on that branch.
// - every open PR has ci and gates for its head; a PR with neither run is reopened (the only way
//   to fire pull_request again).
// - a run that was dropped (cancelled, timed out, failed to start) with nothing newer is re-run;
//   a real failure is left alone.
// - a run stuck past the hung limit is cancelled, so the next pass re-runs it.
// - next and live serve their branch's head; otherwise deploy is dispatched there.
// Nothing is touched within the grace period after a head moved, and all current means nothing
// to do.
import { expect, test } from 'bun:test';
import { reconcile, type Action, type Facts } from '../api/reconcile';

const MIN = 60_000;
const now = 1_000 * MIN;
const opts = { graceMs: 10 * MIN, hungMs: 45 * MIN };
const sha = (c: string) => c.repeat(40);
const old = now - 60 * MIN;
let id = 0;
const ran = (workflow: 'ci' | 'gates', s: string, more: Partial<Facts['runs'][number]> = {}) => ({
	id: ++id,
	workflow,
	sha: s,
	status: 'completed' as const,
	conclusion: 'success' as string | null,
	created: old,
	...more
});

/** Everything as it should be: main checked, next and live served and checked, one PR checked. */
const healthy = (): Facts => ({
	now,
	branches: [
		{ name: 'main', sha: sha('a'), at: old },
		{ name: 'next', carried: sha('a'), sha: sha('b'), at: old },
		{ name: 'live', sha: sha('c'), at: old }
	],
	prs: [{ number: 12, sha: sha('d'), at: old }],
	runs: [
		ran('ci', sha('a')),
		ran('gates', sha('a')),
		ran('gates', sha('b')),
		ran('gates', sha('c')),
		ran('ci', sha('d')),
		ran('gates', sha('d'), { conclusion: 'failure' })
	],
	served: [
		{ env: 'next', commit: sha('b') },
		{ env: 'live', commit: sha('c') }
	]
});
const sorted = (a: Action[]) => [...a].map((x) => JSON.stringify(x)).sort();
const expectActions = (f: Facts, want: Action[]) =>
	expect(sorted(reconcile(f, opts))).toEqual(sorted(want));

test('all current, a real failure included: nothing to do', () => {
	expectActions(healthy(), []);
});

test('a branch head without its runs gets them dispatched', () => {
	const f = healthy();
	f.runs = f.runs.filter((r) => r.sha !== sha('a') && !(r.sha === sha('c')));
	expectActions(f, [
		{ do: 'dispatch', workflow: 'ci', ref: 'main' },
		{ do: 'dispatch', workflow: 'gates', ref: 'main' },
		{ do: 'dispatch', workflow: 'gates', ref: 'live' }
	]);
});

test('a PR head without runs is reopened; a dropped run is re-run', () => {
	const f = healthy();
	f.prs.push({ number: 13, sha: sha('e'), at: old });
	const dropped = ran('ci', sha('a'), { conclusion: 'cancelled' });
	f.runs = f.runs.filter((r) => !(r.sha === sha('a') && r.workflow === 'ci'));
	f.runs.push(
		dropped,
		ran('gates', sha('b'), { conclusion: 'startup_failure', created: old - MIN })
	);
	expectActions(f, [
		{ do: 'reopen', pr: 13 },
		{ do: 'rerun', run: dropped.id }
	]);
});

test('a hung run is cancelled; a run still in time is left alone', () => {
	const f = healthy();
	const hung = ran('ci', sha('d'), {
		status: 'in_progress',
		conclusion: null,
		created: now - 50 * MIN
	});
	const busy = ran('ci', sha('a'), {
		status: 'in_progress',
		conclusion: null,
		created: now - 5 * MIN
	});
	f.runs = f.runs.filter(
		(r) => !(r.workflow === 'ci' && (r.sha === sha('d') || r.sha === sha('a')))
	);
	f.runs.push(hung, busy);
	expectActions(f, [{ do: 'cancel', run: hung.id }]);
});

test('an environment serving an older commit gets a deploy', () => {
	const f = healthy();
	f.served = [
		{ env: 'next', commit: sha('0') },
		{ env: 'live', commit: null }
	];
	expectActions(f, [
		{ do: 'dispatch', workflow: 'deploy', ref: 'next' },
		{ do: 'dispatch', workflow: 'deploy', ref: 'live' }
	]);
});

test('within the grace period after a head moved, nothing is started', () => {
	const f = healthy();
	f.branches[0] = { name: 'main', sha: sha('f'), at: now - 2 * MIN };
	f.branches[1] = { name: 'next', sha: sha('9'), at: now - 2 * MIN };
	f.prs[0] = { number: 12, sha: sha('8'), at: now - 2 * MIN };
	expectActions(f, []);
});
