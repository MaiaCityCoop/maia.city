// G (I-33) avenMAIA streams her work. POST /api/stream/<op> answers with server-sent events while
// the op runs: maia.chat emits text-delta as the model writes, verified once the answer's receipt
// checks out (or withdrawn when it does not), step-started and step-done around each tool call,
// and done with the same result the plain op returns. Tool calls still run only after the answer
// that asked for them is verified. Events leave the server as they happen, not at the end.
import type { ToolCall, AiGateway } from '../api/ai';
import { expect, test, beforeAll } from 'bun:test';
import { useLocal } from '../test/helpers/local';
const {
	provide,
	sql,
	run: runOp,
	actors: { admin, traveler }
} = useLocal('gate-maia-stream', { env: { REDPILL_API_KEY: 'rp-test-secret-key-stream' } });
let sseOp: typeof import('../api/routes/stream').sseOp;

beforeAll(async () => {
	({ sseOp } = await import('../api/routes/stream'));
});

type Ev = { event: string; data: Record<string, unknown> };
type Turn = {
	deltas: string[];
	content: string | null;
	tool_calls?: ToolCall[];
	hold?: Promise<void>;
};
const call = (id: string, name: string, args: unknown) => ({
	id,
	type: 'function' as const,
	function: { name, arguments: JSON.stringify(args) }
});

/** A scripted model that streams its text through onDelta before answering. */
function streaming(turns: Turn[], verified = true): AiGateway {
	let i = 0;
	return {
		chat: async (o: { onDelta?: (t: string) => void }) => {
			const t = turns[i++];
			await t.hold;
			for (const d of t.deltas) o.onDelta?.(d);
			return {
				message: { role: 'assistant', content: t.content, tool_calls: t.tool_calls },
				verified,
				receiptId: `rcpt-${i}`
			};
		}
	};
}

/** Reads SSE events off a response body, one at a time. */
function reader(res: Response) {
	const r = res.body!.getReader();
	const dec = new TextDecoder();
	let buf = '';
	const queue: Ev[] = [];
	return async function next(): Promise<Ev | null> {
		while (!queue.length) {
			const { done, value } = await r.read();
			if (done) return null;
			buf += dec.decode(value, { stream: true });
			let cut: number;
			while ((cut = buf.indexOf('\n\n')) >= 0) {
				const block = buf.slice(0, cut);
				buf = buf.slice(cut + 2);
				if (block.startsWith(':')) continue;
				const event = /^event: (.*)$/m.exec(block)?.[1] ?? 'message';
				const data = /^data: (.*)$/m.exec(block)?.[1] ?? '{}';
				queue.push({ event, data: JSON.parse(data) });
			}
		}
		return queue.shift()!;
	};
}
async function drain(res: Response) {
	const next = reader(res);
	const all: Ev[] = [];
	for (let e = await next(); e; e = await next()) all.push(e);
	return all;
}

test('the stream is server-sent events', () => {
	provide('ai', streaming([{ deltas: ['hi'], content: 'hi' }]));
	const res = sseOp('maia.chat', { messages: [{ role: 'user', content: 'hi' }] }, admin);
	expect(res.headers.get('content-type')).toContain('text/event-stream');
	expect(res.headers.get('cache-control')).toContain('no-cache');
	return drain(res);
});

test('steps and text stream in order; tools run only after the answer is verified', async () => {
	let release = () => {};
	const hold = new Promise<void>((r) => (release = r));
	provide(
		'ai',
		streaming([
			{
				deltas: ['Captur', 'ing it.'],
				content: 'Capturing it.',
				tool_calls: [
					call('c1', 'execute', {
						calls: [
							{
								op: 'artifact.add',
								input: {
									kind: 'other',
									title: 'Streamed idea',
									url: 'https://example.com/streamed-idea'
								}
							}
						]
					})
				]
			},
			{ deltas: ['Saved', ' it.'], content: 'Saved it.', hold }
		])
	);
	const res = sseOp(
		'maia.chat',
		{ messages: [{ role: 'user', content: 'Remember an idea' }] },
		admin
	);
	const next = reader(res);
	const seen: Ev[] = [];
	// Everything up to the finished step arrives while the second answer is still held back.
	for (let e = await next(); e; e = await next()) {
		seen.push(e);
		if (e.event === 'step-done') break;
	}
	expect(seen.map((e) => e.event)).toEqual([
		'text-delta',
		'text-delta',
		'verified',
		'step-started',
		'step-done'
	]);
	expect(seen[0].data.text).toBe('Captur');
	expect(seen[3].data.tool).toBe('execute');
	expect(String(seen[3].data.input)).toContain('artifact.add');
	expect(seen[4].data.ok).toBe(true);
	release();
	for (let e = await next(); e; e = await next()) seen.push(e);
	expect(seen.slice(5).map((e) => e.event)).toEqual([
		'text-delta',
		'text-delta',
		'verified',
		'done'
	]);
	const done = seen.at(-1)!.data as {
		result: { reply: string; steps: unknown[]; receipts: string[] };
	};
	expect(done.result.reply).toStartWith('Saved it.');
	expect(done.result.steps.length).toBe(1);
	expect(done.result.receipts).toEqual(['rcpt-1', 'rcpt-2']);
	const kept = (await sql('SELECT title FROM artifact')).map((r) => r.title);
	expect(kept).toContain('Streamed idea');
});

test('an unverified answer is withdrawn and nothing it asked for runs', async () => {
	const kept = async () => (await sql('SELECT 1 FROM artifact')).length;
	const before = await kept();
	provide(
		'ai',
		streaming(
			[
				{
					deltas: ['Sure'],
					content: 'Sure',
					tool_calls: [
						call('c1', 'execute', {
							calls: [
								{
									op: 'artifact.add',
									input: {
										kind: 'other',
										title: 'Must not exist',
										url: 'https://example.com/must-not-exist'
									}
								}
							]
						})
					]
				}
			],
			false
		)
	);
	const events = await drain(
		sseOp('maia.chat', { messages: [{ role: 'user', content: 'go' }] }, admin)
	);
	expect(events.map((e) => e.event)).toEqual(['text-delta', 'withdrawn', 'error']);
	expect(events[2].data.code).toBe('unverified_answer');
	expect(await kept()).toBe(before);
});

test('a gateway that does not stream still sends the verified text', async () => {
	provide('ai', {
		chat: async () => ({
			message: { role: 'assistant', content: 'Whole answer' },
			verified: true,
			receiptId: 'r'
		})
	});
	const events = await drain(
		sseOp('maia.chat', { messages: [{ role: 'user', content: 'hi' }] }, admin)
	);
	expect(events.map((e) => e.event)).toEqual(['verified', 'text-delta', 'done']);
	expect(events[1].data.text).toBe('Whole answer');
});

test('the stream keeps the op rules: roles and input are checked', async () => {
	provide('ai', streaming([{ deltas: ['x'], content: 'x' }]));
	const denied = await drain(
		sseOp('maia.chat', { messages: [{ role: 'user', content: 'hi' }] }, traveler)
	);
	expect(denied.map((e) => [e.event, e.data.code])).toEqual([['error', 'forbidden']]);
	const bad = await drain(sseOp('maia.chat', { messages: [] }, admin));
	expect(bad[0].event).toBe('error');
	expect(String(bad[0].data.code)).toContain('bad_input');
	const plain = await drain(sseOp('dashboard.summary', {}, admin));
	expect(plain.map((e) => e.event)).toEqual(['done']);
});

test('the plain op is unchanged: one result, no events needed', async () => {
	provide('ai', streaming([{ deltas: ['Hel', 'lo'], content: 'Hello' }]));
	const r = await runOp('maia.chat', { messages: [{ role: 'user', content: 'hi' }] }, admin);
	expect(r.reply).toBe('Hello');
});
