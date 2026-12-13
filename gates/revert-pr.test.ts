import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, base, add, take, states, stream } = queueFixture('q-revert-pr');
test('An all-conflict batch releases its lease without publishing', async () => {
	const a = await add(1);
	const job = await take();
	await sql("select delivery.compose($1,$2,null,null,'{}')", [job.id, [a.id]]);
	expect(await states()).toEqual(['conflict']);
	expect(await stream()).toEqual({ active: null, verified: base });
	expect(
		await sql("select kind from forge_outbox where kind in ('dispatch','revert','pr')")
	).toEqual([]);
	const b = await add(2);
	expect((await take()).members).toEqual([b.id]);
});
