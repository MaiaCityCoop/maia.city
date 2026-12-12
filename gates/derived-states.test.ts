// G-13 (I-9, I-78) merged, proposal and live follow git: the runner reports pushes, the judge
// moves. On next an intent stays merged while next checks it (next_at); it moves to proposal only
// when next is green (state.propose), and to live when live serves it.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';

let runOp: (name: string, input: unknown, user: any) => Promise<any>;
let runCiOp: (name: string, input: unknown, ci: any) => Promise<any>;
useLocal('gate-states');
const admin = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };

beforeAll(async () => {
	({ runOp, runCiOp } = await import('../api/ops'));
});

const push = (branch: string, sha: string) => ({
	sha,
	ref: `refs/heads/${branch}`,
	pr: null,
	event: 'push',
	runId: 'r'
});
const run = (name: string, input: object) => runOp(name, input, admin);

async function workingIntent(pr: number) {
	const { id } = await run('intent.create', {
		title: `Intent for #${pr}`,
		goal: '## First principles\nKeep it small.',
		research: 'r'
	});
	await run('todo.add', { intent: id, title: 't' });
	const g = await run('gate.define', {
		title: `gate ${pr}`,
		runner: 'test',
		spec: { path: `gates/s${pr}.test.ts` },
		rule: '== 1',
		strength: 'tested',
		source: { base64: Buffer.from(`s${pr}`).toString('base64') }
	});
	await run('intent.require', { intent: id, gate: g.id });
	await run('intent.move', { intent: id, state: 'working' });
	await run('intent.update', { intent: id, pr_number: pr });
	return id as string;
}

test('a push to main with a PR merges its intent; next and live follow by ancestry', async () => {
	const id = await workingIntent(81);
	const sha = 'a'.repeat(40);
	await runCiOp('state.merged', { pr: 81 }, push('main', sha));
	let i = await run('intent.get', { intent: id });
	expect(i.state).toBe('merged');
	expect(i.merge_sha).toBe(sha);
	expect(i.trace[0]).toMatchObject({ kind: 'state', title: 'working -> merged' });

	const forNext = await runCiOp('state.candidates', {}, push('next', 'b'.repeat(40)));
	expect(forNext.candidates).toContainEqual({ intent: i.name, merge_sha: sha });
	await runCiOp('state.advance', { shas: [sha] }, push('next', 'b'.repeat(40)));
	// Being checked on next, it stays merged until next is green.
	expect((await run('intent.get', { intent: id })).state).toBe('merged');
	await runCiOp('state.propose', { shas: [sha] }, push('next', 'b'.repeat(40)));
	expect((await run('intent.get', { intent: id })).state).toBe('proposal');

	const forLive = await runCiOp('state.candidates', {}, push('live', 'c'.repeat(40)));
	expect(forLive.candidates.map((c: { merge_sha: string }) => c.merge_sha)).toContain(sha);
	await runCiOp('state.advance', { shas: [sha] }, push('live', 'c'.repeat(40)));
	i = await run('intent.get', { intent: id });
	expect(i.state).toBe('live');
	expect(i.trace[0]).toMatchObject({ kind: 'state', title: 'proposal -> live' });
});

test('unknown PRs and shas change nothing; only CI may report', async () => {
	await runCiOp('state.merged', { pr: 99999 }, push('main', 'd'.repeat(40)));
	const r = await runCiOp(
		'state.advance',
		{ shas: ['e'.repeat(40)] },
		push('next', 'f'.repeat(40))
	);
	expect(r.moved).toEqual([]);
	await expect(run('state.merged', { pr: 1 })).rejects.toThrow('forbidden');
	await expect(
		runCiOp(
			'state.merged',
			{ pr: 1 },
			{ sha: 'a'.repeat(40), ref: 'refs/pull/1/merge', pr: 1, event: 'pull_request', runId: 'r' }
		)
	).rejects.toThrow();
});
