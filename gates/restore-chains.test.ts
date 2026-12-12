// v2 (I-379): the revert's landing on main (gate.revert) puts gates back, not the hand-back.
// I-296: a hand-back puts a gate back only where the blamed intent's version is still the gate's.
// Found by I-288's pipeline model: a and b both version one gate, both merge, bisect blames a, and
// the old restore set the gate to what a replaced while b was merged and required its own version.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';

const { ctx, sql } = useLocal('restore-chains');

test("blaming an earlier merge keeps a later intent's version and re-links its undo", async () => {
	const ops: any = await import('../api/ops');
	const admin = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
	const run = (name: string, input: object = {}): any => ops.runOp(name, input, admin);
	const sha = 'b'.repeat(40);
	const main = { sha, ref: 'refs/heads/main', pr: null, event: 'push', runId: '1' };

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
	const { activeGate } = await import('../test/helpers/active-gate');
	const versioned = await activeGate(admin, def('// base'));
	const retired = await activeGate(admin, def('// kept'));

	const intent = async (title: string, pr: number) => {
		const i = await run('intent.create', { title });
		const goal = '## First principles\nKeep.';
		await run('intent.update', { intent: i.id, goal, research: 'Why.', pr_number: pr });
		await run('todo.add', { intent: i.id, title: 'Ship' });
		return i.id as string;
	};
	const a = await intent('First version', 7);
	const b = await intent('Second version', 8);
	const va = await run('gate.define', def('// a', { id: versioned.id, intent: a }));
	const vb = await run('gate.define', def('// b', { id: versioned.id, intent: b }));
	await run('gate.retire', { id: retired.id, intent: a });
	await run('gate.retire', { id: retired.id, intent: b });
	for (const i of [a, b]) await run('intent.move', { intent: i, state: 'working' });
	expect(va.def_hash).not.toBe(vb.def_hash);

	const gate = async (id: string) => {
		const g = await run('gate.get', { id });
		return { def_hash: g.def_hash, state: g.state };
	};
	// I-379: each merge lands on its own main commit, and the revert of that commit undoes it.
	const merged = { 7: '7'.repeat(40), 8: '8'.repeat(40) } as Record<number, string>;
	const at = (s: string) => ({ ...main, sha: s });
	for (const pr of [7, 8]) {
		await ops.runCiOp('gate.apply', { pr }, at(merged[pr]!));
		await expect(ops.runCiOp('state.merged', { pr }, at(merged[pr]!))).rejects.toThrow(
			'unknown_op'
		);
	}
	expect(await gate(versioned.id)).toEqual({ def_hash: vb.def_hash, state: 'active' });
	expect((await gate(retired.id)).state).toBe('retired');

	const { stagedReview } = await import('../test/helpers/staged-review');
	await stagedReview(sql, [a, b]);
	const { restoreGateChanges } = await import('../api/judge');
	const { transaction } = await import('../api/ops/tx');
	const restore = (id: string, sha: string) =>
		transaction(ctx, (t) => restoreGateChanges(t, id, sha));
	await expect(ops.runCiOp('gate.revert', { shas: [merged[7]] }, main)).rejects.toThrow(
		'snapshot_authority'
	);
	expect(await restore(a, merged[7]!)).toEqual([]);
	expect(await gate(versioned.id)).toEqual({ def_hash: vb.def_hash, state: 'active' });
	expect((await gate(retired.id)).state).toBe('retired');
	expect((await restore(b, merged[8]!)).sort()).toEqual([versioned.id, retired.id].sort());
	expect(await gate(versioned.id)).toEqual({ def_hash: versioned.def_hash, state: 'active' });
	expect(await gate(retired.id)).toEqual({ def_hash: retired.def_hash, state: 'active' });
	expect(await restore(b, merged[8]!)).toEqual([]);
});
test("the restore compares with the gate's own version", async () => {
	const src = await Bun.file('api/judge.ts').text();
	const body = src.slice(src.indexOf('export async function restoreGateChanges'));
	expect(body.slice(0, body.indexOf('\n}\n'))).toContain('g.def_hash');
});
