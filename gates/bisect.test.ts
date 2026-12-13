// Live splits rejected snapshots before they can become a verified base.
import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, add, prepare, take, states, stream, base } = queueFixture('bisect');

test('a known regression among 16 reviewed changes is isolated in five decisions on its path', async () => {
	const entries = [];
	for (let i = 1; i <= 16; i++) entries.push(await add(i));
	const bad = entries[10];
	const sizes: number[] = [];
	let last = base;
	for (let runs = 0; runs < 9; runs++) {
		const job = await take();
		const ok = !job.members.includes(bad.id);
		if (!ok) sizes.push(job.members.length);
		const proof = await prepare(job.id);
		await proof.finish(ok);
		if (ok) last = proof.tip;
		expect((await stream()).verified).toBe(last);
	}
	expect(sizes).toEqual([16, 8, 4, 2, 1]);
	expect(await take()).toBeUndefined();
	expect(await states()).toEqual(entries.map((c) => (c === bad ? 'failed' : 'verified')));
	const { BOARD_SQL } = await import('../api/ops/intents');
	const card = (await sql(BOARD_SQL)).find((r) => r.id === bad.intent);
	expect(card.revision_state).toBe('failed');
});

test('a transient batch failure assigns no blame when the isolated retries pass', async () => {
	const a = await add(17),
		b = await add(18);
	const job = await take();
	expect(job.members).toEqual([a.id, b.id]);
	await (await prepare(job.id)).finish(false);
	expect((await states()).slice(-2)).toEqual(['ready', 'ready']);
	for (const entry of [a, b]) {
		const retry = await take();
		expect(retry.members).toEqual([entry.id]);
		await (await prepare(retry.id)).finish(true);
	}
	expect((await states()).slice(-2)).toEqual(['verified', 'verified']);
});
