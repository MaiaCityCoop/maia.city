import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, base, add, take, prepare, states, stream } = queueFixture('q-one-revert');
test('Repeated failure or replay never schedules a second write', async () => {
	const first = await add(1);
	expect(await add(1, [], first.intent)).toEqual(first);
	const job = await take();
	const proof = await prepare(job.id);
	await expect(sql("select delivery.assign($1,'777')", [job.id])).rejects.toThrow(
		'invalid assignment'
	);
	await proof.finish(false);
	await expect(proof.finish(true)).rejects.toThrow();
	expect(await states()).toEqual(['failed']);
	expect((await stream()).verified).toBe(base);
	expect(await sql("select kind from forge_outbox where adapter='github'")).toEqual([
		{ kind: 'dispatch' }
	]);
});
