// I-379: a red main's rollback moves code and gate versions in one step, and main names a gate
// whose active version is not main's own file. On 2026-12-10 the hand-back restored I-298's gate
// versions at blame time while its code stayed on main until the revert PR landed, so every run
// measured new code against old gates (G-103/G-306 red for 30 minutes); and I-342's merge switched
// on a G-98 version that was not main's file (it imported a deleted script).
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { revertedShas } from '../scripts/branch-intents';
import { divergent } from '../scripts/gate-sources';
import { activeGate } from '../test/helpers/active-gate';

let run: (name: string, input?: object) => Promise<any>;
let ci: (name: string, input: object, claims: CiClaims) => Promise<any>;
const { ctx } = useLocal('gate-rollback');
const admin: User = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, admin);
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
});

const push = (branch: string, sha: string): CiClaims => ({
	sha,
	ref: `refs/heads/${branch}`,
	pr: null,
	event: 'push',
	runId: `r-${sha.slice(0, 4)}`
});
const b64 = (s: string) => Buffer.from(s).toString('base64');
const def = (source: string, more: object = {}) => ({
	title: 'Holds',
	runner: 'test',
	spec: { path: 'gates/x.test.ts' },
	rule: '== 1',
	strength: 'tested',
	scope: 'global',
	source: { base64: b64(source) },
	...more
});
const version = async (id: string) => {
	const g = await run('gate.get', { id });
	return { def_hash: g.def_hash, state: g.state };
};

test("a hand-back keeps the culprit's gate versions until its revert lands on main", async () => {
	const kept = await activeGate(admin, def('// v1'));
	const i = await run('intent.create', { title: 'Breaks main' });
	await run('intent.update', {
		intent: i.id,
		goal: '## First principles\nKeep.',
		research: 'Why.',
		pr_number: 701
	});
	await run('todo.add', { intent: i.id, title: 'Ship' });
	const v2 = await run('gate.define', def('// v2', { id: kept.id, intent: i.id }));
	const added = await run('gate.define', def('// new', { intent: i.id }));
	await run('intent.move', { intent: i.id, state: 'working' });

	const merge = '1'.repeat(40);
	await ci('gate.apply', { pr: 701 }, push('main', merge));
	await expect(ci('state.merged', { pr: 701 }, push('main', merge))).rejects.toThrow('unknown_op');
	const applied = { def_hash: v2.def_hash, state: 'active' };
	expect(await version(kept.id)).toEqual(applied);
	const addedBefore = await version(added.id);
	expect(addedBefore.state).toBe('active');

	// A stale callback and an interrupted Live transaction cannot restore a partial gate set.
	await expect(
		ci('state.red', { pr: 701, sha: merge, gates: ['G-1'] }, push('main', merge))
	).rejects.toThrow('unknown_op');
	const { transaction } = await import('../api/ops/tx');
	const { restoreGateChanges } = await import('../api/judge');
	await expect(
		transaction(ctx, async (t) => {
			expect((await restoreGateChanges(t, i.id, merge)).sort()).toEqual([kept.id, added.id].sort());
			throw Error('interrupted restore');
		})
	).rejects.toThrow('interrupted restore');
	expect(await version(kept.id)).toEqual(applied);
	expect((await version(added.id)).state).toBe('active');

	// gate.revert is main's alone, and a commit no merge applied restores nothing.
	await expect(ci('gate.revert', { shas: [merge] }, push('next', '3'.repeat(40)))).rejects.toThrow(
		'main_only'
	);
	expect(
		(await ci('gate.revert', { shas: ['9'.repeat(40)] }, push('main', '3'.repeat(40)))).restored
	).toEqual([]);
	expect(await version(kept.id)).toEqual(applied);

	// The push that lands the revert puts back exactly what that merge changed, before it is planned.
	const r = await ci('gate.revert', { shas: [merge] }, push('main', '4'.repeat(40)));
	const names = [
		(await run('gate.get', { id: kept.id })).name,
		(await run('gate.get', { id: added.id })).name
	];
	expect(r.restored.sort()).toEqual(names.sort());
	expect(await version(kept.id)).toEqual({ def_hash: kept.def_hash, state: 'active' });
	expect((await version(added.id)).state).not.toBe('active');
	const plan = (await ci('gate.plan', {}, push('main', '5'.repeat(40)))).gates.map(
		(g: { gate_id: string; def_hash: string }) => [g.gate_id, g.def_hash]
	);
	expect(plan).toContainEqual([kept.id, kept.def_hash]);
	expect(plan.map((p: string[]) => p[0])).not.toContain(added.id);

	// A second landing of the same revert changes nothing.
	expect(
		(await ci('gate.revert', { shas: [merge] }, push('main', '6'.repeat(40)))).restored
	).toEqual([]);
});

test('a stale actor has no recovery operation', async () => {
	await expect(ci('state.red', { pr: 701 }, push('main', '2'.repeat(40)))).rejects.toThrow(
		'unknown_op'
	);
	await expect(run('gate.revert', { shas: ['1'.repeat(40)] })).rejects.toThrow();
});
test('the reverted commits are read from a landed commit message', () => {
	const a = 'a'.repeat(40);
	const b = 'b'.repeat(40);
	expect(
		revertedShas(`Revert "x" (#9)\n\nThis reverts commit ${a}.\n\n* This reverts commit ${b}.`)
	).toEqual([a, b]);
	expect(revertedShas('Ship it (I-1) (#10)\n\nreverts nothing')).toEqual([]);
});

test("a planned gate whose locked source is not main's file is divergent; no file is not", () => {
	const same = new TextEncoder().encode('// same');
	const hash = (b: Uint8Array) => bytesToHex(blake3(b));
	const files: Record<string, Uint8Array> = {
		'gates/same.test.ts': same,
		'gates/stale.test.ts': new TextEncoder().encode('// main moved on')
	};
	const gates = [
		{ name: 'G-1', spec: { path: 'gates/same.test.ts' }, source_hash: hash(same) },
		{ name: 'G-98', spec: { path: 'gates/stale.test.ts' }, source_hash: hash(same) },
		{ name: 'G-5', spec: { path: 'gates/live-only.ts' }, source_hash: hash(same) }
	];
	expect(divergent(gates, (p) => files[p] ?? null)).toEqual(['G-98']);
});

test('main judges the divergent gates it reports; the runner reports them before measuring', async () => {
	const g = await activeGate(admin, {
		title: "Every active gate is main's file",
		runner: 'divergence',
		scope: 'global',
		spec: { path: 'divergence/gate-sources' },
		rule: '== 0',
		strength: 'measured',
		source: { base64: b64('reported by the gate runner') }
	});
	const name = (await run('gate.get', { id: g.id })).name;
	await expect(ci('gate.divergence', { gates: [] }, push('next', '7'.repeat(40)))).rejects.toThrow(
		'main_only'
	);
	const red = await ci('gate.divergence', { gates: ['G-98'] }, push('main', '7'.repeat(40)));
	const v = red.verdicts.find((x: { gate: string }) => x.gate === name);
	expect(v).toMatchObject({ value: 1, pass: false });
	const green = await ci('gate.divergence', { gates: [] }, push('main', '8'.repeat(40)));
	expect(green.verdicts.find((x: { gate: string }) => x.gate === name)).toMatchObject({
		value: 0,
		pass: true
	});
	// It is reported, never planned: no PR measures it.
	const plan = (await ci('gate.plan', {}, push('main', '8'.repeat(40)))).gates;
	expect(plan.map((p: { gate_id: string }) => p.gate_id)).not.toContain(g.id);

	const runner = await Bun.file('scripts/gate-runner.ts').text();
	const main = runner.slice(runner.indexOf("if (pr) await callLive('gate.apply'"));
	expect(main.indexOf("'gate.revert'")).toBeGreaterThan(0);
	expect(main.indexOf("'gate.revert'")).toBeLessThan(main.indexOf('await measureGates()'));
	expect(runner).toContain("'gate.divergence'");
});
