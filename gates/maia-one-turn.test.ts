import type { AiMessage } from '../api/ai';
// I-221: avenMAIA finishes a simple board action in one turn. Seen 2026-12-09: "please delegate
// intent 211 and 212" spent her 8 steps on 5 searches (a search matched its whole text, so
// "intent get delegate" found nothing), a 500-row list, two reads and one execute with `to`
// beside input instead of inside it; live answered bad_input and she only said she stopped.
// Now one search with several words answers every op it names, a key outside op/input/each/fields
// is refused saying where it belongs, and a turn that ends on a failed call says that error.
import { expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = {
	id: 'u-one-turn',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { provide, run: runOp } = useLocal('gate-one-turn', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

type Msg = { role: string; content: string | null };
const call = (name: string, args: unknown): AiMessage => ({
	role: 'assistant',
	content: null,
	tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }]
});

/** The model answers with `turns` in order; returns her result and the tool answers she read. */
async function chat(message: string, turns: AiMessage[]) {
	const tool: string[] = [];
	let i = 0;
	provide('ai', {
		chat: async (o: { messages: Msg[] }) => {
			const last = o.messages.at(-1);
			if (last?.role === 'tool') tool.push(last.content ?? '');
			return { message: turns[i++] ?? { role: 'assistant', content: 'Done.' }, verified: true };
		}
	});
	const out = await runOp('maia.chat', { message }, { ...admin });
	provide('ai', null);
	return { out, tool };
}

test('one search with several words answers the schema of every op it names', async () => {
	const { searchOps } = await import('../api/agent-tools');
	const names = (q: string) => searchOps(admin as never, q).operations.map((o) => o.name);
	expect(names('intent.get intent.delegate').slice(0, 2).sort()).toEqual([
		'intent.delegate',
		'intent.get'
	]);
	expect(names('intent get delegate')).toEqual(
		expect.arrayContaining(['intent.get', 'intent.delegate'])
	);
	// One word still means what it meant: every op it appears in, and only those.
	expect(names('brain.').every((n) => n.startsWith('brain.'))).toBe(true);
});

test('a key beside input is refused, saying it belongs inside input; nothing runs', async () => {
	const { executeOps } = await import('../api/agent-tools');
	const idea = await runOp('intent.create', { title: 'Delegate me' }, admin);
	const r = await executeOps(admin as never, [
		{ op: 'intent.delegate', input: { intent: idea.id }, to: 'claude' } as never
	]);
	expect(r.results[0]).toEqual({
		op: 'intent.delegate',
		ok: false,
		error: 'bad_input: to belongs inside input'
	});
	expect((await runOp('intent.get', { intent: idea.id }, admin)).delegate_to ?? null).toBeNull();
});

test('delegating two intents by number ends changed within one turn', async () => {
	const a = await runOp('intent.create', { title: 'First to delegate' }, admin);
	const b = await runOp('intent.create', { title: 'Second to delegate' }, admin);
	const nameOf = async (id: string) => (await runOp('intent.get', { intent: id }, admin)).name;
	const [na, nb] = [await nameOf(a.id), await nameOf(b.id)];
	const { out, tool } = await chat(`please delegate ${na} and ${nb}`, [
		call('search', { query: 'intent.get intent.delegate' }),
		call('execute', {
			calls: [{ op: 'intent.get', each: [{ intent: na }, { intent: nb }], fields: ['title'] }]
		}),
		call('execute', {
			calls: [na, nb].map((intent) => ({ op: 'intent.delegate', input: { intent, to: 'claude' } }))
		}),
		{ role: 'assistant', content: `Delegated ${na} and ${nb} to Claude.` }
	]);
	expect(JSON.parse(tool[0]).operations.map((o: { name: string }) => o.name)).toEqual(
		expect.arrayContaining(['intent.get', 'intent.delegate'])
	);
	expect(out.steps.length).toBeLessThanOrEqual(8);
	expect(out.changes.filter((c: string) => c.startsWith('intent.delegate'))).toHaveLength(2);
});

test('a turn whose last step failed says that error, not only that it stopped', async () => {
	const { STOPPED } = await import('../api/ops/maia');
	const idea = await runOp('intent.create', { title: 'Delegated at the last step' }, admin);
	const search = call('search', { query: 'intent' });
	const wrong = call('execute', {
		calls: [{ op: 'intent.delegate', input: { intent: idea.id }, to: 'claude' }]
	});
	const { out } = await chat('delegate it', [...Array(7).fill(search), wrong]);
	expect(out.reply).toContain(STOPPED);
	expect(out.reply).toContain('intent.delegate');
	expect(out.reply).toContain('to belongs inside input');
});
