import { expect, test } from 'bun:test';
import { reconcile, STUCK_MS, type Facts } from '../api/reconcile';
const MIN = 60_000;
const now = 1_000 * MIN;
const facts = (pr: Partial<Facts['prs'][number]>): Facts => ({
	now,
	branches: [],
	runs: [],
	served: [],
	prs: [
		{
			number: 378,
			sha: 'a'.repeat(40),
			at: now,
			base: 'live',
			head: 'promote/live-0f378d3',
			state: 'CLEAN',
			opened: now - STUCK_MS - 1,
			...pr
		}
	]
});
const opts = { graceMs: 10 * MIN, hungMs: 45 * MIN };

test('the reconcile watchdog lands a green promotion left open for over two minutes', () => {
	expect(STUCK_MS).toBe(2 * MIN);
	expect(reconcile(facts({}), opts)).toEqual([{ do: 'promote', to: 'live', sha: 'a'.repeat(40) }]);
	expect(reconcile(facts({ base: 'next', head: 'promote/next-abc1234' }), opts)).toEqual([
		{ do: 'promote', to: 'next', sha: 'a'.repeat(40) }
	]);
});

test('it leaves a fresh, pending or non-promotion PR alone', () => {
	expect(reconcile(facts({ opened: now - MIN }), opts)).toEqual([]);
	expect(reconcile(facts({ state: 'BLOCKED' }), opts)).toEqual([]);
	expect(reconcile(facts({ state: 'DIRTY' }), opts)).toEqual([]);
	expect(reconcile(facts({ head: 'aven/some-work', base: 'next' }), opts)).toEqual([]);
});

test('lost events recover through one actor pass, with no duplicate signed action', () => {
	const f = facts({});
	f.signed = 'a'.repeat(40);
	f.branches.push({ name: 'main', sha: 'main', at: now });
	f.runs = (['ci', 'gates'] as const).map((workflow, id) => ({
		workflow,
		id,
		sha: 'main',
		status: 'completed',
		created: now,
		conclusion: 'success'
	}));
	expect(reconcile(f, opts)).toEqual([
		{ do: 'promote', to: 'live', sha: f.signed },
		{ do: 'promote', to: 'next', sha: 'main' }
	]);
	f.runs[1]!.conclusion = 'failure';
	expect(reconcile(f, opts)).toEqual([{ do: 'promote', to: 'live', sha: f.signed }]);
});
