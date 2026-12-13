// I-232: an admin attaches images to a message to avenMAIA. Each image is a blob (blob.put,
// BLAKE3, deduped) kept as an artifact of kind image, and the model reads it in that turn only:
// later turns carry a short note instead of the bytes. The token estimate counts an image as a
// fixed cost, not its base64 length, so one screenshot cannot spend a whole turn's budget.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-images', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const {
	ctx,
	provide,
	run: runOp
} = useLocal('gate-images', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

type Msg = { role: string; content: string | null; images?: string[] };
/** A 1x1 PNG. */
const PNG =
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** One turn with a scripted model; returns her result and the messages the model was given. */
async function chat(input: Record<string, unknown>) {
	let seen: Msg[] = [];
	provide('ai', {
		chat: async (o: { messages: Msg[] }) => {
			seen = o.messages;
			return { message: { role: 'assistant', content: 'I see a dot.' }, verified: true };
		}
	});
	try {
		const out = await runOp('maia.chat', input, { ...admin });
		return { out, seen };
	} finally {
		provide('ai', null);
	}
}

test('an attached image reaches the model in its turn and is kept as an image artifact', async () => {
	const { hash } = await runOp('blob.put', { base64: PNG, contentType: 'image/png' }, admin);
	const { out, seen } = await chat({ message: 'What is in this picture?', images: [hash] });
	expect(out.reply).toBe('I see a dot.');
	const asked = seen.at(-1)!;
	expect(asked.role).toBe('user');
	expect(asked.content).toBe('What is in this picture?');
	expect(asked.images).toEqual([`data:image/png;base64,${PNG}`]);

	const artifacts = await runOp('artifact.list', {}, admin);
	const kept = artifacts.find((a: { blob_hash: string }) => a.blob_hash === hash);
	expect(kept?.kind).toBe('image');

	const { messages } = await runOp('maia.history', {}, admin);
	const mine = messages.findLast((m: { role: string }) => m.role === 'user');
	expect(mine.images).toEqual([{ artifact: kept.id, hash, content_type: 'image/png' }]);
});

test('a later turn carries a note about the image, not its bytes', async () => {
	const { seen } = await chat({ message: 'And now?' });
	const earlier = seen.find((m) => m.content?.startsWith('What is in this picture?'))!;
	expect(earlier.images ?? []).toEqual([]);
	expect(earlier.content).toContain('[1 image sent with this message]');
	expect(seen.at(-1)).toMatchObject({ role: 'user', content: 'And now?' });
	expect(seen.at(-1)!.images ?? []).toEqual([]);
});

test('only stored png, jpeg, webp or gif images are taken; nothing is kept otherwise', async () => {
	const before = (await runOp('maia.history', {}, admin)).messages.length;
	const text = await runOp(
		'blob.put',
		{ base64: Buffer.from('hello').toString('base64'), contentType: 'text/plain' },
		admin
	);
	await expect(chat({ message: 'Look', images: [text.hash] })).rejects.toThrow('bad_image');
	await expect(chat({ message: 'Look', images: ['0'.repeat(64)] })).rejects.toThrow('bad_image');
	await expect(
		chat({ message: 'Look', images: Array.from({ length: 5 }, () => '0'.repeat(64)) })
	).rejects.toThrow();
	expect((await runOp('maia.history', {}, admin)).messages.length).toBe(before);
});

test('the model gets images as content parts; their tokens are a fixed estimate', async () => {
	const { toOpenAi, ask, budget, IMAGE_TOKENS } = await import('../api/ai');
	const url = `data:image/png;base64,${PNG}`;
	expect(toOpenAi({ role: 'user', content: 'Look', images: [url] })).toEqual({
		role: 'user',
		content: [
			{ type: 'text', text: 'Look' },
			{ type: 'image_url', image_url: { url } }
		]
	});
	expect(toOpenAi({ role: 'user', content: 'Plain' })).toEqual({ role: 'user', content: 'Plain' });

	// A 4 MB screenshot is about a million characters of base64: as text it would exceed the budget.
	const big = `data:image/png;base64,${'A'.repeat(4_000_000)}`;
	const limit = budget({ steps: 2, tokens: 50_000 });
	const answer = await ask({
		db: ctx.db,
		gateway: {
			chat: async () => ({ message: { role: 'assistant', content: 'ok' }, verified: true })
		},
		prompt: { id: 'test', version: 1, text: 'You look at images.' } as never,
		messages: [{ role: 'user', content: 'Look', images: [big] }],
		budget: limit
	});
	expect(answer.message.content).toBe('ok');
	expect(limit.spent.tokens).toBeLessThan(IMAGE_TOKENS + 1000);
});

test('the chat attaches images through blob.put and sends their hashes', () => {
	const ui = readFileSync(new URL('../src/lib/MaiaChat.svelte', import.meta.url), 'utf8');
	expect(ui).toMatch(/type="file"[^>]*accept="image\/png,image\/jpeg,image\/webp,image\/gif"/);
	expect(ui).toMatch(/onpaste=/);
	const upload = readFileSync(new URL('../src/lib/maia-images.ts', import.meta.url), 'utf8');
	expect(upload).toContain("'blob.put'");
});
