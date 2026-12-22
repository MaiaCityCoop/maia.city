import type { AiMessage } from '../api/ai';
// G-62 (I-176) avenMAIA is a subset of her account, decided by the same authorize as any agent.
// The admin, 2026-12-09: "avenMAIA shouldn't have some exception/position, it follows the same ACC
// patterns its human has" and "avenMAIA should be a subset of the authenticated account". Before
// this, api/maia-policy.ts narrowed her calls by their input and refused with not_for_avenmaia.
// Now she may do full artifact and identity management through her chat; outside her group
// (members.list) and beyond her person she is refused with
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

test('her group is every artifact and identity op the admin has, and nothing human', () => {
	const m = matrix();
	const mgmt = m.admin.filter((c) => /^(artifact|identity)\./.test(c));
	expect(mgmt.length).toBeGreaterThan(0);
	for (const c of mgmt) expect(m.avenmaia, c).toContain(c);
	for (const c of ['dashboard.summary', 'artifact.list']) expect(m.avenmaia, c).toContain(c);
	for (const c of m.avenmaia) expect(c).not.toMatch(/^(members\.|billing\.|mail\.)/);
});

test('authorize decides: refused outside her group and beyond her person, with its own code', () => {
	for (const c of ['artifact.update', 'artifact.add', 'identity.create', 'identity.update'])
		expect(code(her('admin'), c), c).toBe('ok');
	expect(code(her('admin'), 'members.list')).toBe('forbidden');
	// Beyond her person: a traveler's avenMAIA has none of it.
	for (const c of ['artifact.add', 'identity.create', 'artifact.ingest'])
		expect(code(her('traveler'), c), c).toBe('forbidden');
});

test('through her chat she adds, renames and links artifacts and identities', async () => {
	const { out } = await chat('Add the article and name its author.', [
		execute([
			{
				op: 'artifact.add',
				input: { kind: 'article', title: 'Kiln notes', url: 'https://example.com/kiln' }
			},
			{
				op: 'identity.create',
				input: { kind: 'human', name: 'Kiln Author', links: ['https://kiln-author.example.com'] }
			}
		]),
		{ role: 'assistant', content: 'Added the article and its author.' }
	]);
	expect(out.changes).toEqual([
		expect.stringMatching(/^artifact\.add\b/),
		expect.stringMatching(/^identity\.create\b/)
	]);
	const lib = await run('artifact.library', {}, admin);
	expect(lib.map((a: { title: string }) => a.title)).toContain('Kiln notes');
});

test('a refusal answers authorize code and ends her turn instead of retrying', async () => {
	const { out, asked } = await chat('List the members.', [
		execute([{ op: 'members.list', input: {} }]),
		execute([{ op: 'members.list', input: {} }], 'c2')
	]);
	expect(asked).toBe(1);
	expect(out.reply).toMatch(/members\.list \(forbidden\)/);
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
