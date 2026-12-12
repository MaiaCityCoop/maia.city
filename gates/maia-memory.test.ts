// G (I-35) avenMAIA remembers. Each admin's conversation is stored on live, append-only, with her
// tool steps in summary; maia.chat takes only the new message and the server sends her the newest
// turns that fit in 100k (estimated) tokens, oldest dropped first, the system prompt always kept.
// maia.history returns only the caller's own conversation; the chat loads it when it opens.
import type { AiMessage as Msg } from '../api/ai';
import { expect, test, beforeAll, afterAll } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';
const {
	run: runOp,
	actors: { admin, traveler: tom }
} = useLocal('gate-maia-memory', { env: { REDPILL_API_KEY: 'rp-test-secret-key-memory' } });
const ada = { ...admin, id: 'u-ada' },
	bob = { ...admin, id: 'u-bob', name: 'Bob' },
	eve = { ...admin, id: 'u-eve', name: 'Eve' };
let setAiGateway: typeof import('../api/ai').setAiGateway;
beforeAll(async () => {
	({ setAiGateway } = await import('../api/ai'));
});
afterAll(() => setAiGateway(null));

/** A model that answers with the given replies in turn and records every prompt it was sent. */
function model(reply: (i: number) => Msg) {
	const seen: Msg[][] = [];
	return {
		seen,
		gateway: {
			chat: async (o: { messages: Msg[] }) => {
				seen.push(o.messages.map((m) => ({ ...m })));
				return { message: reply(seen.length - 1), verified: true, receiptId: `r${seen.length}` };
			}
		}
	};
}
const text = (content: string): Msg => ({ role: 'assistant', content });
const say = (user: typeof ada, message: string) => runOp('maia.chat', { message }, user);

test('the conversation persists: the next turn is sent the earlier ones', async () => {
	const m = model((i) => text(`reply ${i + 1}`));
	setAiGateway(m.gateway);
	expect((await say(ada, 'first')).reply).toBe('reply 1');
	await say(ada, 'second');
	const sent = m.seen[1];
	expect(sent[0].role).toBe('system');
	expect(sent.slice(1).map((x) => [x.role, x.content])).toEqual([
		['user', 'first'],
		['assistant', 'reply 1'],
		['user', 'second']
	]);
	const h = await runOp('maia.history', {}, ada);
	expect(h.messages.map((x: Msg) => [x.role, x.content])).toEqual([
		['user', 'first'],
		['assistant', 'reply 1'],
		['user', 'second'],
		['assistant', 'reply 2']
	]);
});

test('tool steps are stored with the answer, in summary', async () => {
	const call = {
		id: 'c1',
		type: 'function' as const,
		function: { name: 'execute', arguments: JSON.stringify({ calls: [{ op: 'intent.list' }] }) }
	};
	setAiGateway(
		model((i) =>
			i === 0 ? { role: 'assistant', content: null, tool_calls: [call] } : text('listed')
		).gateway
	);
	await say(bob, 'list them');
	const last = (await runOp('maia.history', {}, bob)).messages.at(-1);
	expect(last.content).toBe('listed');
	expect(last.steps.map((s: { tool: string; ok: boolean }) => [s.tool, s.ok])).toEqual([
		['execute', true]
	]);
});

test('each admin has their own conversation', async () => {
	const m = model(() => text('hello Eve'));
	setAiGateway(m.gateway);
	await say(eve, 'hi');
	expect(m.seen[0].slice(1).map((x) => x.content)).toEqual(['hi']);
	const eves = (await runOp('maia.history', {}, eve)).messages.map((x: Msg) => x.content);
	expect(eves).toEqual(['hi', 'hello Eve']);
	expect(JSON.stringify(eves)).not.toContain('first');
	const denied = await runOp('maia.history', {}, tom).then(
		() => null,
		(e) => e
	);
	expect(denied?.message).toContain('forbidden');
});

test('the context rolls: newest turns within 100k tokens, oldest dropped first', async () => {
	const user = { ...admin, id: 'u-long', name: 'Lou' };
	// Each reply is about 25k tokens (100k characters at ~4 characters per token).
	const m = model((i) => text(`${i}:${'x'.repeat(100_000)}`));
	setAiGateway(m.gateway);
	for (let i = 0; i < 6; i++) await say(user, `turn ${i}`);
	const sent = m.seen.at(-1)!;
	const chars = sent.reduce((n, x) => n + (x.content?.length ?? 0), 0);
	expect(chars / 4).toBeLessThanOrEqual(100_000);
	expect(sent[0].role).toBe('system');
	expect(sent.at(-1)!.content).toBe('turn 5');
	const kept = sent.slice(1).map((x) => x.content!.slice(0, 7));
	// The newest replies survive, the oldest are gone; at least three earlier replies fit.
	expect(kept).toContain('4:xxxxx');
	expect(kept).toContain('2:xxxxx');
	expect(kept).not.toContain('0:xxxxx');
	expect(kept).not.toContain('turn 0');
	// Nothing was deleted: the full history is still stored.
	expect((await runOp('maia.history', {}, user)).messages.length).toBe(12);
});

test('the chat loads the history and sends only the new message', () => {
	const chat = readFileSync('src/lib/MaiaChat.svelte', 'utf8');
	expect(chat).toContain("op<History>('maia.history'");
	expect(chat).toMatch(/\{ message: text \}/);
	expect(chat).not.toMatch(/\{ messages \}/);
});
