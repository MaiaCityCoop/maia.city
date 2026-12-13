// PR health is read-only. Work and verification failures come from Live.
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
	checks: [],
	changesRequested: false,
	intent: { name: 'I-206', held: false },
	...o
});

test('open todos on an active PR stay quiet for an hour, draft or ready', () => {
	for (const draft of [true, false]) {
		const work = pr({ draft, openTodos: true });
		expect(needs(work, busy)).toBeNull();
		expect(needs(work, quiet)).toBe('no recent push');
	}
});
test('Live failures, timeouts and conflicts override open work while claim and person label hold', () => {
	expect(needs(pr({ mergeable: 'dirty' }), busy)).toBe('it conflicts with main');
	for (const revision of ['failed', 'paused', 'conflict'] as const) {
		const issue = pr({ openTodos: true, revision });
		expect(needs(issue, busy)).toBe(
			revision === 'conflict'
				? 'Live could not compose the reviewed revision'
				: `Live verification ${revision}`
		);
		expect(needs({ ...issue, labels: ['needs-person'] }, busy)).toBeNull();
		expect(needs({ ...issue, intent: { name: 'I-206', held: true } }, busy)).toBeNull();
	}
});
test('a check title cannot suppress a reported failure', () => {
	const issue = factsOf(
		{
			id: 'intent',
			name: 'I-1',
			pr_number: 1,
			held: false,
			revision: null,
			open: true,
			facts: {
				conflict: false,
				review: false,
				queued: false,
				pushed_at: pushedAt,
				checks: [{ name: 'lint', state: 'failed', title: '0 failed, 0 not reported, 1 open' }]
			}
		},
		busy
	);
	expect(needs(issue, busy)).toBe('lint failure');
});
