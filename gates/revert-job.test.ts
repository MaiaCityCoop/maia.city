import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, base, key, add, take, prepare, states, stream } = queueFixture('q-revert-job');
test('Conflicts cannot omit unrelated members or trigger a revert', async () => {
	const a = await add(1);
	const b = await add(2);
	const job = await take();
	for (const bad of [[a.id, a.id], ['999']])
		await expect(
			sql("select delivery.compose($1,$2,$3,$4,'{}')", [job.id, bad, base, key])
		).rejects.toThrow('invalid conflicts');
	expect(await states()).toEqual(['checking', 'checking']);
	const proof = await prepare(job.id, [a.id]);
	await proof.finish(true);
	expect(await states()).toEqual(['conflict', 'verified']);
	expect((await stream()).verified).toBe(proof.tip);
	expect(await sql("select kind from forge_outbox where kind='revert'")).toEqual([]);
	expect(await sql("select id::text from delivery.change where state='verified'")).toEqual([
		{ id: b.id }
	]);
});
