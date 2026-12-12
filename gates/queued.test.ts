// G (I-59) The board shows what waits in the merge queue. When the merge queue tests a PR, the
// runner tells live (state.queue): its intent is marked queued on the board; if the queue run
// fails it drops out alone, the mark is cleared and the trace says why; landing on main clears it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { waitingReason } from '../api/shared';
import { claims } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, ci } = useLocal('gate-queued', { as: person });

const queue = (pr: number): CiClaims => ({
	sha: 'e'.repeat(40),
	ref: `refs/heads/gh-readonly-queue/main/pr-${pr}-${'f'.repeat(40)}`,
	pr,
	event: 'merge_group',
	runId: `q${pr}`
});
const main = claims.main('1'.repeat(40), { runId: 'm1' });
const row = async (id: string) =>
	(await run('intent.list')).find((x: { id: string }) => x.id === id);

async function working(title: string, pr: number) {
	const i = await run('intent.create', { title, state: 'working' });
	await run('intent.update', { intent: i.id, pr_number: pr });
	return i.id as string;
}

test('a queued PR is marked on its intent until it lands on main', async () => {
	const id = await working('In the queue', 301);
	await ci('state.queue', { status: 'queued' }, queue(301));
	expect((await row(id)).queued_at).toBeTruthy();
	await ci('state.merged', { pr: 301 }, main);
	const after = await row(id);
	expect([after.state, after.queued_at]).toEqual(['merged', null]);
});

test('a failing queue run drops its PR alone and says so', async () => {
	const id = await working('Drops out', 302);
	await ci('state.queue', { status: 'queued' }, queue(302));
	await ci('state.queue', { status: 'dropped', gates: ['G-9'] }, queue(302));
	expect((await row(id)).queued_at).toBeNull();
	const trace = (await run('intent.get', { intent: id })).trace as {
		kind: string;
		title: string;
	}[];
	expect(trace[0].kind).toBe('blocked');
	expect(trace[0].title).toMatch(/merge queue/i);
	expect(trace[0].title).toContain('G-9');
});

test('only a merge-queue run may say so', async () => {
	await expect(ci('state.queue', { status: 'queued' }, main)).rejects.toThrow();
	await expect(run('state.queue', { status: 'queued' })).rejects.toThrow();
});

test('the board carries it live and the card shows it; the runner reports it', () => {
	const board = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
	expect(board).toContain('waitingReason(board.prs[i.pr_number]');
	const pr = { queued: true, conflict: false, review: false, checks: [] };
	expect(waitingReason(pr, null)).toBe('queued to merge');
	expect(waitingReason({ ...pr, queued: false }, null)).not.toBe('queued to merge');
	expect(board).toContain('i.revision_state');
	const runner = readFileSync('scripts/gate-runner.ts', 'utf8');
	expect(runner).toContain("'state.queue'");
	expect(runner).toContain("'dropped'");
});
