// G (I-33) The chat shows avenMAIA's work as it streams. src/lib/sse.ts parses server-sent events
// however the bytes are split; the chat streams maia.chat through opStream, shows each step and
// the text as it arrives (marked unverified until verified, cleared when withdrawn), and falls back
// to the plain maia.chat op only when the stream cannot be opened.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const chat = readFileSync('src/lib/MaiaChat.svelte', 'utf8');

test('SSE parsing survives events split across chunks', async () => {
	const { sseParser } = await import('../src/lib/sse');
	const got: { event: string; data: unknown }[] = [];
	const push = sseParser((event, data) => got.push({ event, data }));
	const wire =
		'event: text-delta\ndata: {"text":"Hel"}\n\n' +
		': keep-alive\n\n' +
		'event: text-delta\ndata: {"text":"lo"}\n\n' +
		'event: done\ndata: {"result":{"reply":"Hello"}}\n\n';
	for (let i = 0; i < wire.length; i += 7) push(wire.slice(i, i + 7));
	expect(got).toEqual([
		{ event: 'text-delta', data: { text: 'Hel' } },
		{ event: 'text-delta', data: { text: 'lo' } },
		{ event: 'done', data: { result: { reply: 'Hello' } } }
	]);
});

test('the chat streams maia.chat and falls back to the plain op', () => {
	expect(chat).toContain("opStream<Reply>('maia.chat'");
	expect(chat).toContain("op<Reply>('maia.chat'");
	expect(chat).toContain('stream_unavailable');
	expect(chat).not.toMatch(/fetch\(|redpill|REDPILL|openai|apiKey/i);
});

test('the chat handles every event the stream sends', () => {
	for (const e of ['text-delta', 'verified', 'withdrawn', 'step-started', 'step-done'])
		expect(chat).toContain(`'${e}'`);
	expect(chat).toMatch(/unverified/);
});

test('opStream lives with the other API calls and reads the stream route', () => {
	const api = readFileSync('src/lib/api.ts', 'utf8');
	expect(api).toContain('export async function opStream');
	expect(api).toContain('/api/stream/');
	expect(api).toContain('sseParser');
	expect(api).toContain("event === 'done'");
	expect(api).toContain("event === 'error'");
	expect(api).toContain('stream_unavailable');
});
