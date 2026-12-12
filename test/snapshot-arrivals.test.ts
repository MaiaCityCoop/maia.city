import { expect, test } from 'bun:test';
import { queueFixture } from './helpers/live-queue';

const { add, take, prepare, sql, states, stream, key } = queueFixture('snapshot-arrivals');

test('ten arrivals survive an active verifier and a held conflict excludes only its own revision', async () => {
	const initial = await add(1);
	const first = await take();
	const active = await prepare(first.id);
	const waiting = [];
	for (let n = 2; n <= 11; n++) waiting.push(await add(n));
	expect(await take()).toBeUndefined();
	expect(await states()).toEqual(['checking', ...waiting.map(() => 'ready')]);
	await active.finish(true);

	const batch = await take();
	expect(batch.members).toEqual(waiting.map((c) => c.id));
	const held = waiting[4];
	const peers = waiting.filter((c) => c !== held);
	const proof = await prepare(batch.id, [held.id]);
	await proof.finish(true);
	expect(await stream()).toEqual({ active: null, verified: proof.tip });
	expect(await states()).toEqual([
		'verified',
		...waiting.map((c) => (c === held ? 'conflict' : 'verified'))
	]);
	expect(await take()).toBeUndefined();

	const pending = async (id: string) => {
		await sql('select delivery.stage($1,$2,$2)', [id, key]);
		return sql(`select m->>'id' as id, m->>'intent' as intent, m->>'head' as head
			from delivery.pending, jsonb_array_elements(members) with ordinality as member(m, pos)
			order by pos`);
	};
	expect(await pending(batch.id)).toEqual([initial, ...peers]);

	const fixed = await add(12, [], held.intent);
	const retry = await take();
	expect(retry.members).toEqual([fixed.id]);
	await (await prepare(retry.id)).finish(true);
	expect(await pending(retry.id)).toEqual([initial, ...peers, fixed]);
	expect(await take()).toBeUndefined();
});
