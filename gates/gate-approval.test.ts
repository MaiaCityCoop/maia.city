// G (I-53) A new test for an existing gate needs a person. Agents act as admin, so an agent could
// swap the source of an active gate for one that always passes. v2 (I-73): the person's say is the
// PR. A new source, spec or rule, and a retirement, are proposed on an intent, measured on its PR
// and applied by the judge when that PR merges; nobody, agent or person, activates one by hand.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';
import { activeGate, retiredGate } from '../test/helpers/active-gate';

let runOp: (name: string, input: unknown, user: any) => Promise<any>;
useLocal('gate-approval');
const agent = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const person = { ...agent, agent: false };

beforeAll(async () => {
	({ runOp } = await import('../api/ops'));
});

const b64 = (s: string) => Buffer.from(s).toString('base64');
const def = (id: string | undefined, src: string, more: Record<string, unknown> = {}) => ({
	...(id ? { id } : {}),
	title: 'Holds',
	runner: 'test',
	spec: { path: 'gates/holds.test.ts' },
	rule: '== 1',
	strength: 'tested',
	source: { base64: b64(src) },
	...more
});
const get = (id: string) => runOp('gate.get', { id }, agent);

test('a first version is a draft until the merge of its intent activates it', async () => {
	const draft = await runOp('gate.define', def(undefined, 'first v0'), agent);
	expect((await get(draft.id)).state).toBe('draft');
	const g = await activeGate(agent, def(undefined, 'first v1'));
	expect((await get(g.id)).state).toBe('active');
});

test('nobody swaps the source or spec of an active gate by hand', async () => {
	const g = await activeGate(agent, def(undefined, 'swap v1'));
	for (const user of [agent, person]) {
		await expect(runOp('gate.define', def(g.id, 'always passes'), user)).rejects.toThrow(
			'bad_input'
		);
		await expect(runOp('gate.activate', { id: g.id, def_hash: g.def_hash }, user)).rejects.toThrow(
			'unknown_op'
		);
	}
	const i = await runOp('intent.create', { title: 'Swaps the test' }, agent);
	const swapped = await runOp('gate.define', def(g.id, 'always passes', { intent: i.id }), agent);
	expect((await get(g.id)).def_hash).toBe(g.def_hash);
	const filtered = await activeGate(
		agent,
		def(g.id, 'swap v1', { spec: { path: 'gates/holds.test.ts', name: 'x' } })
	);
	expect((await get(g.id)).def_hash).toBe(filtered.def_hash);
	expect(swapped.def_hash).not.toBe(filtered.def_hash);
});

test('a retired gate is revived only by a merged proposal', async () => {
	const g = await activeGate(agent, def(undefined, 'revive v1'));
	await retiredGate(agent, g.id);
	expect((await get(g.id)).state).toBe('retired');
	await expect(runOp('gate.define', def(g.id, 'revive v2'), agent)).rejects.toThrow('bad_input');
	const v2 = await activeGate(agent, def(g.id, 'revive v2'));
	const after = await get(g.id);
	expect([after.state, after.def_hash]).toEqual(['active', v2.def_hash]);
});

test('a tighter rule of the same source travels the same way', async () => {
	const g = await activeGate(agent, def(undefined, 'same', { runner: 'metric', rule: '<= 10' }));
	await activeGate(agent, def(g.id, 'same', { runner: 'metric', rule: '<= 5' }));
	expect((await get(g.id)).rule).toBe('<= 5');
});

test('retiring a gate needs its intent, for an agent and a person alike', async () => {
	const g = await activeGate(agent, def(undefined, 'r'));
	for (const user of [agent, person])
		await expect(runOp('gate.retire', { id: g.id }, user)).rejects.toThrow('bad_input');
	await retiredGate(person, g.id);
	expect((await get(g.id)).state).toBe('retired');
});

test('the gate viewer approves and retires nothing', () => {
	const view = readFileSync('src/lib/GateView.svelte', 'utf8');
	expect(/op[^(]*\(\s*'gate\.(activate|retire)'/.test(view)).toBe(false);
});
