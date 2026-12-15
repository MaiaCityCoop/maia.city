// A permanent refusal parks one write. Throttling still applies to the whole adapter.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { User } from '../api/identity';
import type { Write } from '../api/ops/forge-outbox';

const admin: User = {
	id: 'u-isolate',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
let outbox: typeof import('../api/ops/forge-outbox');

const order: string[] = [];
let refused: Error | null = null;
let throttle: Error | null = null;
const publisher = {
	publish: async (input: { content: string }) => {
		order.push(input.content);
		if (throttle) throw throttle;
		if (input.content === 'isolated' && refused) throw refused;
		return { id: `z-${input.content}` };
	},
	read: async () => ({}),
	reschedule: async () => ({}),
	cancel: async () => ({})
};
const { ctx, sql, provide } = useLocal('gate-isolation', { as: admin });
const post = (content: string): Write =>
	({ kind: 'publish', post: content, input: { content } }) as never;
const put = (...writes: Write[]) =>
	outbox.enqueue(
		ctx,
		(text, params) => sql(text, params),
		writes.map((write) => ({ write }))
	);
const dueNow = () => sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);

beforeAll(async () => {
	provide('publisher', publisher as never);
	outbox = await import('../api/ops/forge-outbox');
});
afterEach(async () => {
	order.length = 0;
	refused = null;
	throttle = null;
	await sql('DELETE FROM forge_outbox');
});

test('a failure says whether it is a rate limit, a refusal or worth a retry', async () => {
	const { failureOf } = await import('../api/outbox/failure');
	expect(failureOf(new Error('x /y: 403 refused: not allowed'), 1)).toBe('refused');
	expect(failureOf(new Error('x /y: 401'), 1)).toBe('refused');
	expect(failureOf(new Error('x /y: 410'), 1)).toBe('refused');
	expect(failureOf(new Error('x /y: 429'), 1)).toBe('throttled');
	// A bare 403 still pauses the lane: never less careful than it was.
	expect(failureOf(new Error('x /y: 403'), 1)).toBe('throttled');
	// A 500 or a network error is tried again with backoff; a 404 or 422 parks after three tries.
	expect(failureOf(new Error('x /y: 500'), 1)).toBe('retry');
	expect(failureOf(new Error('fetch failed'), 1)).toBe('retry');
	expect(failureOf(new Error('x /y: 422'), 1)).toBe('retry');
	expect(failureOf(new Error('x /y: 422'), 3)).toBe('refused');
});

test('a refused write parks, and the next write is sent in the same drain', async () => {
	refused = new Error('zernio /posts: 403 refused: not allowed');
	await put(post('isolated'), post('k1'));
	await outbox.drainJob(ctx);
	expect(order).toEqual(['isolated', 'k1']);
	const [parked] = await sql(
		`SELECT attempts, error, parked_at IS NOT NULL AS parked,
		        not_before > now() + interval '50 minutes' AS later
		 FROM forge_outbox WHERE sent_at IS NULL`
	);
	expect(parked).toMatchObject({ attempts: 1, parked: true, later: true });
	expect(parked.error).toContain('403 refused');
	// Asked again, the parked row keeps its key and its park; the service is not asked.
	await put(post('isolated'));
	await outbox.drainJob(ctx);
	expect(order).toEqual(['isolated', 'k1']);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NULL')).toHaveLength(1);
	// An hour later (a permission granted meanwhile) it is tried again and sent.
	refused = null;
	await dueNow();
	expect((await outbox.drainJob(ctx)).sent).toBe(1);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NULL')).toHaveLength(0);
});

test('a rate limit pauses the lane and parks nothing; after it, writes resume in arrival order', async () => {
	throttle = new Error('zernio /posts: 429');
	await put(post('m0'), post('m1'), post('m2'));
	await outbox.drainJob(ctx);
	expect(order).toEqual(['m0']);
	const rows = await sql('SELECT parked_at FROM forge_outbox WHERE sent_at IS NULL');
	expect(rows.every((r) => r.parked_at === null)).toBe(true);
	throttle = null;
	order.length = 0;
	await dueNow();
	await outbox.drainJob(ctx);
	expect(order).toEqual(['m0', 'm1', 'm2']);
});
