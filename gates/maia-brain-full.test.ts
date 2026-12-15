import type { AiMessage } from '../api/ai';
// G (I-167) avenMAIA has full brain access. Samuel, 2026-12-08: she may run every brain op for the
// admin she talks to: recall, get, capture (a standing rule too), correct, forget, handoff and the
// rest. Before this her policy listed three brain ops and refused a standing capture as
// not_for_avenmaia, and the refusal told the admin she "may only archive ideas or change their
// title and description", which was wrong for a brain op. The ops' own guards still hold for her
// as for every agent (a person's standing rule stays the person's, I-110). I-176: her calls are
// decided by authorize alone (api/maia-policy.ts is gone), so the brain ops are asserted on it.
import { beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

let opNames: string[] = [];
let authorize: (user: any, capability: string) => void;
let refusedReply: (what: string) => string;
const admin: User = {
	id: 'u-full-brain',
	name: 'Sam',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { provide, run } = useLocal('gate-full-brain', { env: { REDPILL_API_KEY: 'rp-test' } });

beforeAll(async () => {
	const ops = await import('../api/ops');
	opNames = ops.ops.map((o: { name: string }) => o.name);

	({ authorize } = await import('../api/access'));
	({ refusedReply } = await import('../api/ops/maia'));
});
const maia = { ...admin, agent: true, client: 'avenMAIA' };

const execute = (calls: unknown[], id = 'c1'): AiMessage => ({
	role: 'assistant',
	content: null,
	tool_calls: [
		{ id, type: 'function', function: { name: 'execute', arguments: JSON.stringify({ calls }) } }
	]
});

/** The model answers with `turns` in order; returns her result and what the model was sent. */
async function chat(message: string, turns: AiMessage[]) {
	const seen: { role: string; content: string | null }[][] = [];
	let i = 0;
	provide('ai', {
		chat: async (o: { messages: any[] }) => (
			seen.push(structuredClone(o.messages)), { message: turns[i++], verified: true }
		)
	});
	const out = await run('maia.chat', { message }, admin);
	return { out, seen };
}

test('every brain op is hers, a standing capture too', () => {
	const brain = opNames.filter((n) => n.startsWith('brain.'));
	for (const op of ['recall', 'get', 'capture', 'correct', 'forget', 'handoff'])
		expect(brain).toContain(`brain.${op}`);
	const human = ['brain.job_set', 'brain.dream_claim', 'brain.dream_done'];
	for (const op of brain.filter((o) => !human.includes(o)))
		expect(() => authorize(maia, op)).not.toThrow();
});

test('a refusal names what was refused and does not claim she may only edit ideas', () => {
	expect(refusedReply('members.list (forbidden)')).toContain('members.list (forbidden)');
	expect(refusedReply('members.list (forbidden)')).not.toMatch(/only archive ideas/);
	expect(refusedReply('members.list (forbidden)')).not.toContain('not_for_avenmaia');
});

test('she captures a standing rule, corrects it, hands off and forgets, all through her chat', async () => {
	const { out } = await chat('Make it a rule: deploy only after the gates are green.', [
		execute([
			{
				op: 'brain.capture',
				input: { text: 'Deploy only after the gates are green.', standing: true }
			}
		]),
		{ role: 'assistant', content: 'Saved as a standing rule.' }
	]);
	expect(out.changes).toEqual(['brain.capture']);
	expect(out.reply).not.toContain('not_for_avenmaia');
	const found = await run('brain.recall', { query: 'deploy gates green' }, admin);
	const item = found.items.find((m: any) => /gates are green/.test(m.content ?? m.text));
	expect(item).toBeTruthy();
	const got = await run('brain.get', { id: item.id }, admin);
	expect((got.memory ?? got).standing).toBe(true);

	const later = await chat('Fix it and hand off, then forget it.', [
		execute([
			{
				op: 'brain.correct',
				input: { id: item.id, text: 'Deploy only after every gate is green.', impact: 'x' }
			},
			{ op: 'brain.handoff', input: { project: 'maia.city', text: 'Rule corrected.' } },
			{ op: 'brain.forget', input: { id: item.id } }
		]),
		{ role: 'assistant', content: 'Done.' }
	]);
	expect(later.out.reply).not.toContain('not_for_avenmaia');
	expect(later.out.changes).toEqual([
		`brain.correct ${item.id}`,
		'brain.handoff',
		`brain.forget ${item.id}`
	]);
});

test('her role no longer tells her she cannot mark a standing rule', async () => {
	const { seen } = await chat('hi', [{ role: 'assistant', content: 'Hi.' }]);
	const system = seen[0][0].content ?? '';
	expect(system).not.toMatch(/cannot mark a standing rule/i);
	expect(system).toMatch(/standing/);
	const src = readFileSync('api/ops/maia.ts', 'utf8');
	expect(src).not.toMatch(/standing === true/);
});
