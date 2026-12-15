// G (I-249) Every write to an outside service goes through one budgeted outbox in Neon.
// 2026-12-09, found on live: a loop of writes ran a service into its limit, and for ten minutes
// every write was refused and lost. Now a write is a row first:
//   - unsent writes with the same key merge: one delivery, the newest;
//   - a burst stops at the adapter's budget and the rest waits for the next drain;
//   - a write the service throttles (429) waits with backoff and pauses its lane;
//   - the drain forgets sent rows after a day.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { User } from '../api/identity';
import type { Write } from '../api/ops/forge-outbox';

const admin: User = { id: 'u-outbox', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { provide, ctx, sql } = useLocal('gate-outbox', { as: admin });

let outbox: typeof import('../api/ops/forge-outbox');

/** A Zernio that records what it was asked to publish, or answers with an error. */
const published: string[] = [];
let refuse: Error | null = null;
const publisher = {
	publish: async (input: { content: string }) => {
		published.push(input.content);
		if (refuse) throw refuse;
		return { id: `z-${input.content}` };
	},
	read: async () => ({}),
	reschedule: async () => ({}),
	cancel: async () => ({})
};
const post = (content: string, id = content): Write =>
	({ kind: 'publish', post: id, input: { content } }) as never;

beforeAll(async () => {
	provide('publisher', publisher as never);
	outbox = await import('../api/ops/forge-outbox');
});
afterEach(async () => {
	published.length = 0;
	refuse = null;
	await sql('DELETE FROM forge_outbox');
});

const put = (...writes: Write[]) =>
	outbox.enqueue(
		ctx,
		(text, params) => sql(text, params),
		writes.map((write) => ({ write }))
	);
const unsent = () =>
	sql('SELECT key, body, attempts, error FROM forge_outbox WHERE sent_at IS NULL ORDER BY seq');
const dueNow = () => sql('UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL');

test('a queued write is sent by the drain and kept as sent', async () => {
	await put(post('a1'));
	expect((await outbox.drainJob(ctx)).sent).toBe(1);
	expect(published).toEqual(['a1']);
	expect(await unsent()).toHaveLength(0);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NOT NULL')).toHaveLength(1);
});

test('a throttled write waits with backoff, pauses its lane, and is sent again later', async () => {
	refuse = new Error('zernio /posts: 429');
	await put(post('c1'), post('c2'));
	await outbox.drainJob(ctx);
	// The service said slow down: the second write was not asked at all.
	expect(published).toEqual(['c1']);
	const rows = await unsent();
	expect(rows.map((r) => [r.key, r.attempts])).toEqual([
		['publish:c1', 1],
		['publish:c2', 0]
	]);
	expect(rows[0].error).toContain('429');
	// A new write waits too, without asking the service again.
	await put(post('c3'));
	await outbox.drainJob(ctx);
	expect(published).toEqual(['c1']);
	// The backoff over and the service willing again: the drain sends all, oldest first.
	refuse = null;
	await dueNow();
	expect((await outbox.drainJob(ctx)).sent).toBe(3);
	expect(published).toEqual(['c1', 'c1', 'c2', 'c3']);
	expect(await unsent()).toHaveLength(0);
});

test('unsent writes with the same key merge: one delivery, the newest', async () => {
	for (let i = 1; i <= 30; i++) await put(post(`run ${i}`, 'same'));
	const rows = await unsent();
	expect(rows).toHaveLength(1);
	expect(rows[0].body.input.content).toBe('run 30');
	expect((await outbox.drainJob(ctx)).sent).toBe(1);
	expect(published).toEqual(['run 30']);
});

test('mail merges the same way', async () => {
	const id = crypto.randomUUID();
	for (let i = 1; i <= 30; i++)
		await put({
			kind: 'mail',
			mail: {
				id,
				flow: 'level-2',
				to: 'test@example.invalid',
				values: { name: `run ${i}` },
				user_id: null
			}
		} as never);
	const rows = await unsent();
	expect(rows).toHaveLength(1);
	expect(rows[0].body.mail.values.name).toBe('run 30');
	const mail = await import('../api/mail');
	const start = mail.outbox().length;
	expect((await outbox.drainJob(ctx)).sent).toBe(1);
	expect(
		mail
			.outbox()
			.slice(start)
			.map((m) => m.text)
	).toEqual([expect.stringContaining('run 30')]);
});

test("a burst stops at the adapter's minute budget; the rest waits for the drain", async () => {
	const { OUTBOX } = await import('../api/outbox');
	const { perMinute } = OUTBOX.zernio.budget as { perMinute: number };
	await put(...Array.from({ length: perMinute + 10 }, (_, i) => post(`e${i}`)));
	await outbox.drainJob(ctx);
	expect(published).toHaveLength(perMinute);
	expect(await unsent()).toHaveLength(10);
	expect((await outbox.drainJob(ctx)).sent).toBe(0);
	// A minute later the budget has room again.
	await sql(
		`UPDATE forge_outbox SET sent_at = sent_at - interval '61 seconds' WHERE sent_at IS NOT NULL`
	);
	expect((await outbox.drainJob(ctx)).sent).toBe(10);
	expect(await unsent()).toHaveLength(0);
});

test('the drain forgets completed writes after a day', async () => {
	expect(outbox.keyOf(post('x', '7'))).toBe('publish:7');
	expect(outbox.keyOf(post('x', '7'))).not.toBe(outbox.keyOf(post('x', '8')));
	await put(post('cleanup'));
	await outbox.drainJob(ctx);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NOT NULL')).toHaveLength(1);
	await sql("UPDATE forge_outbox SET sent_at=now()-interval '2 days'");
	await outbox.drainJob(ctx);
	expect(await sql('SELECT 1 FROM forge_outbox')).toHaveLength(0);
});
