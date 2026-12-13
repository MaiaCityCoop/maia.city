// G (I-98) The brain's embeddings go only through an attested connection. Memory text leaves
// the system only to RedPill serving whose TEE attestation verified, over a TLS-pinned channel,
// and a batch's vectors are used only when its own receipt verifies. The embeddings connection
// is its own, not avenMAIA's chat connection, so each checks the receipt of its own exchange.
// The verifier is faked here: no network.
import { expect, mock, test } from 'bun:test';

// api/config reads these on import; nothing here connects to them.
process.env.API_URL ??= 'http://localhost:0';
process.env.DATABASE_URL ??= 'postgresql://localhost/none';

const opened: { verified: boolean; key?: string }[] = [];
let receiptOk = true;
const calls: unknown[] = [];

mock.module('@phala/aci-verifier/runtime', () => ({
	connectAci: async (o: { serving?: { requireVerified?: boolean; requireReceipt?: boolean } }) => {
		expect(o.serving).toEqual({ requireVerified: true, requireReceipt: true });
		const conn = { verified: true };
		opened.push(conn);
		return {
			baseURL: 'https://tee.test/v1',
			identity: {
				expiresAt: Date.now() + 60_000,
				transcript: { verdict: { verified: true, line: 'VERIFIED' } }
			},
			fetch: async (_url: string, init: { body: string }) => {
				calls.push(JSON.parse(init.body));
				const { input } = JSON.parse(init.body) as { input: string[] };
				return new Response(
					JSON.stringify({
						object: 'list',
						data: input.map((_, i) => ({ object: 'embedding', index: i, embedding: [1, 0, 0, 0] }))
					}),
					{ headers: { 'content-type': 'application/json' } }
				);
			},
			verifyReceipt: async () => ({
				receiptId: 'r1',
				transcript: {
					verdict: { verified: receiptOk, line: receiptOk ? 'VERIFIED' : 'NOT VERIFIED' }
				}
			}),
			refresh: async () => {},
			close: async () => {}
		};
	}
}));

test('embeddings use their own attested connection and need a verified receipt', async () => {
	const { attestedEmbeddings } = await import('../api/ai');
	const { embedAll, sized } = await import('../api/brain/embed');
	const batch = attestedEmbeddings('k', 'qwen/qwen3-embedding-8b', 2);
	const embedder = sized('qwen/qwen3-embedding-8b', 2, batch);
	const got = await embedAll(embedder, ['kiln', 'glaze']);
	expect(got?.model).toBe('qwen/qwen3-embedding-8b@2');
	expect(got?.vectors).toEqual([
		[1, 0],
		[1, 0]
	]);
	expect(calls[0]).toMatchObject({ model: 'qwen/qwen3-embedding-8b', dimensions: 2 });
	expect(opened.length).toBe(1);
	receiptOk = false;
	await expect(batch(['secret words'])).rejects.toThrow(/receipt not verified/);
	expect(await embedAll(embedder, ['secret words'])).toBeNull();
	const other = attestedEmbeddings('k', 'qwen/qwen3-embedding-8b', 2);
	receiptOk = true;
	await other(['x']);
	expect(opened.length).toBe(2);
});

test('the brain is configured with the attested embedder, never a plain one', async () => {
	const src = await Bun.file(new URL('../api/ops/brain-recall.ts', import.meta.url)).text();
	expect(src).toMatch(/attestedEmbeddings\(/);
	expect(src).not.toMatch(/\bhosted\(/);
});
