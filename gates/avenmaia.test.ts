// G (I-29) avenMAIA orchestrates through the same two tools as every agent. maia.chat (admins
// only) runs the model's tool calls (search, execute) through runOp as the caller, marked
// as agent avenMAIA; an answer whose receipt is not verified is refused before any tool runs;
// the gateway key never appears in what the op returns.
import type { AiMessage as Msg } from '../api/ai';
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
const KEY = 'rp-test-secret-key-0123456789';
const {
	provide,
	sql,
	run: runOp,
	actors: { admin, traveler }
} = useLocal('gate-avenmaia', { env: { REDPILL_API_KEY: KEY } });

/** A scripted model: each turn returns the next message; records what it was offered. */
function scripted(turns: Msg[], verified = true) {
	const seen: { tools: { function: { name: string } }[]; messages: Msg[] }[] = [];
	let i = 0;
	return {
		seen,
		gateway: {
			chat: async (o: { messages: Msg[]; tools: { function: { name: string } }[] }) => {
				seen.push(o);
				return { message: turns[i++], verified, receiptId: `rcpt-${i}` };
			}
		}
	};
}
const call = (id: string, name: string, args: unknown) => ({
	id,
	type: 'function' as const,
	function: { name, arguments: JSON.stringify(args) }
});

test('avenMAIA writes through execute as the caller, marked as agent avenMAIA', async () => {
	const m = scripted([
		{ role: 'assistant', content: null, tool_calls: [call('c1', 'search', { query: 'brain' })] },
		{
			role: 'assistant',
			content: null,
			tool_calls: [
				call('c2', 'execute', {
					calls: [{ op: 'brain.capture', input: { text: 'Delegated to Claude' } }]
				})
			]
		},
		{ role: 'assistant', content: 'Done: recorded the delegation.' }
	]);
	provide('ai', m.gateway);
	const r = await runOp(
		'maia.chat',
		{ messages: [{ role: 'user', content: 'Delegate it' }] },
		admin
	);
	expect(r.reply).toStartWith('Done: recorded the delegation.');
	expect(r.steps.map((s: { tool: string; ok: boolean }) => [s.tool, s.ok])).toEqual([
		['search', true],
		['execute', true]
	]);
	expect(m.seen[0].tools.map((t) => t.function.name).sort()).toEqual(['execute', 'search']);
	const [t] = await sql(
		`SELECT person, agent FROM brain_memory WHERE content = 'Delegated to Claude'`
	);
	expect([t.person, t.agent]).toEqual([admin.name, 'avenMAIA']);
	expect(JSON.stringify(r)).not.toContain(KEY);
});

test('only admins may talk to avenMAIA', async () => {
	provide('ai', scripted([{ role: 'assistant', content: 'hi' }]).gateway);
	const e = await runOp(
		'maia.chat',
		{ messages: [{ role: 'user', content: 'hi' }] },
		traveler
	).then(
		() => null,
		(x) => x
	);
	expect(e?.message).toContain('forbidden');
});

test('an unverified answer is refused before any tool runs', async () => {
	const memories = async () => (await sql('SELECT 1 FROM brain_memory')).length;
	const before = await memories();
	provide(
		'ai',
		scripted(
			[
				{
					role: 'assistant',
					content: null,
					tool_calls: [
						call('c1', 'execute', {
							calls: [{ op: 'brain.capture', input: { text: 'Should not exist' } }]
						})
					]
				}
			],
			false
		).gateway
	);
	const e = await runOp('maia.chat', { messages: [{ role: 'user', content: 'go' }] }, admin).then(
		() => null,
		(x) => x
	);
	expect(e?.message).toContain('unverified');
	expect(await memories()).toBe(before);
});

test('a runaway tool loop stops after a bounded number of rounds', async () => {
	const loop: Msg[] = Array.from({ length: 50 }, (_, i) => ({
		role: 'assistant',
		content: null,
		tool_calls: [call(`c${i}`, 'search', {})]
	}));
	const m = scripted(loop);
	provide('ai', m.gateway);
	const r = await runOp('maia.chat', { messages: [{ role: 'user', content: 'loop' }] }, admin);
	expect(m.seen.length).toBeLessThanOrEqual(10);
	expect(r.reply).toContain('stopped');
});
