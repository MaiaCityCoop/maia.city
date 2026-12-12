// I-14: a gate change travels with its intent's PR and takes effect when that PR merges.
// v2 (I-379): a red main's hand-back keeps them; the landing of the revert undoes them.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { stagedReview } from '../test/helpers/staged-review';

const { sql, ctx } = useLocal('pipeline');

test('a proposed change is measured on its PR only, applied at merge, undone when red', async () => {
	const ops: any = await import('../api/ops');
	const admin = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
	const run = (name: string, input: object = {}): any => ops.runOp(name, input, admin);
	const sha = 'b'.repeat(40);
	const main = { sha, ref: 'refs/heads/main', pr: null, event: 'push', runId: '1' };
	const pr = (n: number) => ({
		...main,
		ref: `refs/pull/${n}/merge`,
		pr: n,
		event: 'pull_request'
	});
	const ci = (name: string, input: object, claims: object = main): any =>
		ops.runCiOp(name, input, claims);
	const def = (source: string, more: object = {}) => ({
		title: 'Holds',
		runner: 'test',
		spec: { path: 'gates/x.test.ts' },
		rule: '== 1',
		strength: 'tested',
		scope: 'global',
		source: { base64: Buffer.from(source).toString('base64') },
		...more
	});
	// v2 (I-73): fixtures become active the one way there is, through a merged intent.
	const { activeGate } = await import('../test/helpers/active-gate');
	const global = (source: string) => activeGate(admin, def(source));
	const changed = await global('// v1');
	const dropped = await global('// old');

	const i = await run('intent.create', { title: 'Stricter' });
	const goal = '## First principles\nKeep.';
	await run('intent.update', { intent: i.id, goal, research: 'Why.', pr_number: 7 });
	await run('todo.add', { intent: i.id, title: 'Ship' });
	const v2 = await run('gate.define', def('// v2', { id: changed.id, intent: i.id }));
	const added = await run('gate.define', def('// new', { intent: i.id }));
	await run('gate.retire', { id: dropped.id, intent: i.id });
	await run('intent.move', { intent: i.id, state: 'working' });
	await expect(
		run('gate.define', def('// v2', { id: changed.id, intent: i.id, rule: '>= 0' }))
	).rejects.toThrow('looser_rule');

	const plan = async (claims: object) =>
		Object.fromEntries(
			(await ci('gate.plan', {}, claims)).gates.map((g: any) => [g.gate_id, g.def_hash])
		);
	const before = { [changed.id]: changed.def_hash, [dropped.id]: dropped.def_hash };
	const after = { [changed.id]: v2.def_hash, [added.id]: added.def_hash };
	expect(await plan(pr(7))).toEqual(after);
	expect(await plan(pr(8))).toEqual(before);
	expect(await plan(main)).toEqual(before);
	// Nobody is asked to approve it on the side.
	expect((await run('decision.list')).gates).toBeUndefined();

	const report = { gate_id: changed.id, def_hash: v2.def_hash, value: 1 };
	expect((await ci('gate.report', report, pr(7))).pass).toBe(true);
	await expect(ci('gate.report', report, pr(8))).rejects.toThrow('stale_def');

	await ci('gate.apply', { pr: 7 });
	expect(await plan(main)).toEqual(after);
	await stagedReview(sql, [i.id]);
	const shown = (await run('release.pending')).intents[0].gates.map((g: any) => g.change);
	expect(shown.sort()).toEqual(['changed', 'new', 'retired']);
	await expect(ci('state.red', { pr: 7, sha, gates: ['G-1'] })).rejects.toThrow('unknown_op');
	await expect(ci('gate.revert', { shas: [sha] })).rejects.toThrow('snapshot_authority');
	const { restoreGateChanges } = await import('../api/judge');
	const { transaction } = await import('../api/ops/tx');
	expect(await transaction(ctx, (t) => restoreGateChanges(t, i.id, '9'.repeat(40)))).toEqual([]);
	expect((await run('release.pending')).intents[0].gates).toHaveLength(3);
	expect((await transaction(ctx, (t) => restoreGateChanges(t, i.id, sha))).sort()).toEqual(
		[changed.id, added.id, dropped.id].sort()
	);
	await expect(run('release.pending')).rejects.toThrow('incomplete_release_review');
	expect((await run('gate.get', { id: changed.id })).def_hash).toBe(changed.def_hash);
	expect((await run('gate.get', { id: dropped.id })).state).toBe('active');
	expect((await run('gate.get', { id: added.id })).state).not.toBe('active');
});
