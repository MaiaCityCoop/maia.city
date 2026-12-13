import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { base, add, take, prepare, expire, states, stream } = queueFixture('q-stale-blame');
test('An expired verifier cannot blame a replacement or revoke green', async () => {
	await add(1);
	const old = await take();
	const first = await prepare(old.id);
	await expire(old.id);
	const next = await take();
	expect(next.id).not.toBe(old.id);
	await expect(first.finish(false)).rejects.toThrow();
	expect(await stream()).toEqual({ verified: base, active: next.id });
	const fresh = await prepare(next.id);
	await fresh.finish(true);
	await expect(first.finish(false)).rejects.toThrow();
	expect(await states()).toEqual(['verified']);
	expect((await stream()).verified).toBe(fresh.tip);
});
