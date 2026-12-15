// I-61: every card with an open PR says why it waits. I-220: what it waits on is stored as GitHub's
// webhook (or the reconcile pass's refresh) reports it, and the board follows it live.
import { recordingForge } from '../test/helpers/fixtures';
import { expect, test } from 'bun:test';
import type { PrCheck, PrFacts } from '../api/shared';
import { useLocal } from '../test/helpers/local';

const { provide, run, ctx } = useLocal('waiting');

const pr: PrFacts = { base: 'main', conflict: false, review: false, queued: false, checks: [] };
const check = (state: PrCheck['state']): PrCheck[] => [{ name: 'lint', state }];
test('each blocker is named, and no open PR is without a reason', async () => {
	const { waitingReason, prStatus } = await import('../api/shared');
	const cases: [any, RegExp][] = [
		// I-486: GitHub's conflict with main is no reason; live's own conflict is (prStatus below).
		[{ ...pr, conflict: true }, /say READY/],
		// I-462: live's own review approves, so GitHub asking for one is no reason to wait.
		[{ ...pr, review: true }, /say READY/],
		[{ ...pr, checks: check('failed') }, /failed: lint/],
		[{ ...pr, draft: true }, /draft/],
		[{ ...pr, checks: check('running') }, /running: lint/],
		[{ ...pr, checks: check('passed') }, /say READY/],
		[pr, /say READY/],
		[undefined, /not read/]
	];
	for (const [facts, says] of cases) expect(waitingReason(facts, null)).toMatch(says);
	expect(prStatus(pr, 'conflict').reason).toBe('merge conflict');
	expect(waitingReason(pr, 'Which colour?')).toMatch(/person.*decision/);
});

test('live keeps the facts of every open PR, and the card shows the reason', async () => {
	const open = await run('intent.create', { title: 'Open' });
	await run('intent.update', { intent: open.id, pr_number: 7 });
	await run('intent.create', { title: 'No PR' });
	let asked = 0;
	provide(
		'forge',
		recordingForge({
			// I-319: the fallback reads every open PR's snapshot in one call.
			openPulls: async () => {
				asked++;
				return [{ number: 7, sha: 'f'.repeat(40), at: 0, facts: { ...pr, conflict: true } }];
			}
		}).forge
	);
	// Read from GitHub once (here the refresh; on live mostly the webhook), then from the table.
	const { refreshOpen } = await import('../api/ops/github-events');
	await refreshOpen(ctx);
	expect(asked).toBe(1);
	const status = await run('intent.pr_status');
	expect(asked).toBe(1);
	expect(status[open.id]).toMatchObject({ conflict: true });
	expect(Object.keys(status)).toEqual([open.id]);
	provide('forge', null);

	const board = await Bun.file('src/lib/IntentBoard.svelte').text();
	expect(board).toContain('board.prs[i.pr_number]');
	expect(board).toContain('waitingReason(');
});

test('wait-pr reads live verdict over GitHub facts; the board does not need it (I-484)', async () => {
	const { verdictOf } = await import('../scripts/wait-pr');
	expect(verdictOf(pr, 'verified').state).toBe('verified');
	expect(verdictOf({ ...pr, checks: check('failed') }, 'verified').state).toBe('failed');
	for (const red of ['failed', 'paused', 'refused'] as const)
		expect(verdictOf(pr, red)).toEqual({ state: 'failed', reason: `Live verification ${red}` });
	expect(verdictOf(pr, 'checking').reason).toBe('Live verification: checking');
	expect(verdictOf(pr, 'blocked').state).toBe('pending');
	expect(verdictOf(pr, null).reason).toMatch(/say READY/);
	expect(verdictOf(undefined, 'failed').reason).toBe('PR state not read');
});
