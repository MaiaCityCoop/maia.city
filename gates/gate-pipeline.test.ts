// I-14: a gate change travels with its intent's PR and takes effect when that PR merges.
// v2 (I-379): a red main's hand-back keeps them; the landing of the revert undoes them.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { closeWork } from '../test/helpers/close-work';

useLocal('pipeline');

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
	await ci('state.merged', { pr: 7 });

	const { openRelease } = await import('../api/ops/release');
	await closeWork(i.id);
	await run('intent.move', { intent: i.id, state: 'proposal' });
	await openRelease(ops.contextFor(admin), sha);
	const shown = (await run('release.pending')).intents[0].gates.map((g: any) => g.change);
	expect(shown.sort()).toEqual(['changed', 'new', 'retired']);

	// I-379: the hand-back keeps the versions while the code is on main; the revert's landing
	// (gate.revert, keyed by the merge commit) puts them back.
	await ci('state.red', { pr: 7, sha, gates: ['G-1'] });
	expect(await plan(main)).toEqual(after);
	await ci('gate.revert', { shas: [sha] });
	expect(await plan(main)).toEqual(before);

	expect(await Bun.file('scripts/gate-runner.ts').text()).toContain("'gate.apply'");
});
