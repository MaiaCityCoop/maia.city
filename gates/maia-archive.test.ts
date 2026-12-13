import type { AiMessage } from '../api/ai';
// G-62 (I-176) avenMAIA is a subset of her account, decided by the same authorize as any agent.
// The admin, 2026-12-09: "avenMAIA shouldn't have some exception/position, it follows the same ACC
// patterns its human has" and "avenMAIA should be a subset of the authenticated account - like full
// intent and artifact management". Before this, api/maia-policy.ts narrowed her calls by their
// input (intent.move only to archived, intent.update only title and description) and refused with
// not_for_avenmaia. Now she may do full intent, todo, trace and artifact management through her
// chat; outside her group (gate.define, members.list) and beyond her person she is refused with
// authorize's own code, and a refusal still ends her turn instead of being retried (I-42).
import { beforeAll, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

let authorize: (user: any, capability: string) => void;
let matrix: () => Record<string, string[]>;
const admin: User = {
	id: 'u-maia-acc',
	name: 'Sam',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { provide, run } = useLocal('gate-acc', { env: { REDPILL_API_KEY: 'rp-test' } });
const her = (role: string) => ({ ...admin, role, liveRole: role, agent: true, client: 'avenMAIA' });

beforeAll(async () => {
	({ authorize, matrix } = await import('../api/access'));
});

const execute = (calls: unknown[], id = 'c1'): AiMessage => ({
	role: 'assistant',
	content: null,
	tool_calls: [
		{ id, type: 'function', function: { name: 'execute', arguments: JSON.stringify({ calls }) } }
	]
});

/** The model answers with `turns` in order; returns her result and how many times it was asked. */
async function chat(message: string, turns: AiMessage[]) {
	let i = 0;
	provide('ai', { chat: async () => ({ message: turns[i++], verified: true }) });
	const out = await run('maia.chat', { message }, admin);
	return { out, asked: i };
}

const code = (user: any, capability: string) => {
	try {
		authorize(user, capability);
		return 'ok';
	} catch (e) {
		return (e as { code?: string }).code;
	}
};

test('her group is every intent, todo, trace and artifact op the admin has, and nothing human', () => {
	const m = matrix();
	const mgmt = m.admin.filter((c) => /^(intent|todo|trace|artifact)\./.test(c));
	expect(mgmt.length).toBeGreaterThan(20);
	for (const c of mgmt) expect(m.avenmaia).toContain(c);
	for (const c of ['gate.get', 'gate.list', 'gate.library', 'dashboard.summary', 'brain.recall'])
		expect(m.avenmaia).toContain(c);
	for (const c of m.avenmaia)
		expect(c).not.toMatch(
			/^(gate\.(define|retire|skill|audit)|members\.|billing\.|mail\.|ci\.|release\.)/
		);
});

test('authorize decides: refused outside her group and beyond her person, with its own code', () => {
	for (const c of ['intent.move', 'intent.update', 'todo.add', 'artifact.update', 'trace.append'])
		expect(code(her('admin'), c)).toBe('ok');
	for (const c of ['gate.define', 'gate.retire', 'members.list', 'release.sign'])
		expect(code(her('admin'), c)).not.toBe('ok');
	expect(code(her('admin'), 'gate.define')).toBe('forbidden');
	expect(code(her('admin'), 'members.list')).toBe('forbidden');
	// A traveler's avenMAIA has only what the traveler has and her group allows: none of it.
	for (const c of ['intent.create', 'intent.move', 'todo.add', 'artifact.ingest'])
		expect(code(her('traveler'), c)).toBe('forbidden');
});

test('through her chat she defines, edits, moves and archives an intent and manages its todos', async () => {
	const goal = '## First principles\n\nCuts the old path.\n\n## Touches\n\n- api/x.ts';
	const created = await run('intent.create', { title: 'Seed for avenMAIA' }, admin);
	const id = created.id;
	const { out } = await chat('Define it, add a todo, then archive it.', [
		execute([
			{ op: 'intent.update', input: { intent: id, goal, research: 'Read the code.' } },
			{ op: 'todo.add', input: { intent: id, title: 'Write it' } },
			{ op: 'trace.append', input: { intent: id, kind: 'note', title: 'Defined by avenMAIA' } },
			{ op: 'intent.move', input: { intent: id, state: 'archived' } }
		]),
		{ role: 'assistant', content: 'Defined, a todo added, then archived.' }
	]);
	expect(out.reply).not.toContain('not_for_avenmaia');
	expect(out.changes).toEqual([
		`intent.update ${id}`,
		`todo.add ${id}`,
		`trace.append ${id}`,
		`intent.move ${id}`
	]);
	const got = await run('intent.get', { intent: id }, admin);
	expect(got.state).toBe('archived');
	expect(got.goal).toContain('## First principles');
	expect(got.todos.length).toBe(1);
});

test('a refusal answers authorize code and ends her turn instead of retrying', async () => {
	const { out, asked } = await chat('Define a gate.', [
		execute([
			{
				op: 'gate.define',
				input: { title: 't', runner: 'test', spec: { path: 'x' }, rule: '== 1' }
			}
		]),
		execute([{ op: 'gate.define', input: {} }], 'c2')
	]);
	expect(asked).toBe(1);
	expect(out.reply).toMatch(/gate\.define \(forbidden\)/);
	expect(out.reply).not.toContain('not_for_avenmaia');
	expect(out.changes).toEqual([]);
});

test('there is one mechanism: the policy module and its refusal code are gone', () => {
	expect(existsSync('api/maia-policy.ts')).toBe(false);
	const src = readFileSync('api/ops/maia.ts', 'utf8');
	expect(src).not.toMatch(/maia-policy|not_for_avenmaia|allowedShape|firstRefused/);
	expect(src).toMatch(/isRefusal/);
	expect(src).toMatch(/return \{ reply: refusedReply\(/);
	expect(src).not.toMatch(/You do not define intents/);
});
