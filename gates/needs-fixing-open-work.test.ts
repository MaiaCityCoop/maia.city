// Historical check titles remain read-only PR facts, never worker dispatches.
import { expect, test } from 'bun:test';
import { factsOf } from '../api/ops/stall-sweep';
import { needs, QUIET_MS, type PrFacts } from '../api/stall';

const pushedAt = '2026-12-09T15:50:00Z';
const busy = Date.parse('2026-12-09T16:05:00Z');
const quiet = Date.parse(pushedAt) + QUIET_MS + 1;
const pr = (o: Partial<PrFacts>): PrFacts => ({
	number: 511,
	draft: false,
	labels: [],
	mergeable: 'blocked',
	pushedAt,
	wokenAt: null,
	checks: [],
	changesRequested: false,
	intent: { name: 'I-206', held: false },
	...o
});
const judge = (title: string) => ({ name: 'maia judge', conclusion: 'failure', output: { title } });

test('a judge red only for open todos does not flag active work', () => {
	for (const draft of [true, false])
		expect(
			needs(pr({ draft, checks: [judge('0 failed, 0 not reported, 4 open')] }), busy)
		).toBeNull();
});

test('it wakes the worker once nothing was pushed for an hour, draft or ready', () => {
	for (const draft of [true, false])
		expect(needs(pr({ draft, checks: [judge('0 failed, 0 not reported, 1 open')] }), quiet)).toBe(
			'its worker went quiet'
		);
});

test('a failed or unreported gate, or any other failed check, is reported immediately', () => {
	expect(needs(pr({ checks: [judge('1 failed, 0 not reported, 2 open')] }), busy)).toBe(
		'maia judge failure'
	);
	expect(needs(pr({ checks: [judge('0 failed, 3 not reported, 0 open')] }), busy)).toBe(
		'maia judge failure'
	);
	const ci = {
		name: 'ci',
		conclusion: 'failure',
		output: { title: '0 failed, 0 not reported, 1 open' }
	};
	expect(needs(pr({ checks: [ci] }), busy)).toBe('ci failure');
});

test('stored check titles distinguish open work from a failed measurement', () => {
	const reason = (title: string) =>
		needs(
			factsOf(
				{
					id: 'intent',
					name: 'I-1',
					pr_number: 1,
					held: false,
					facts: {
						conflict: false,
						review: false,
						queued: false,
						pushed_at: pushedAt,
						checks: [{ name: 'maia judge', state: 'failed', title }]
					}
				},
				busy
			),
			busy
		);
	expect(reason('0 failed, 0 not reported, 1 open')).toBeNull();
	expect(reason('1 failed, 0 not reported, 1 open')).toBe('maia judge failure');
});
