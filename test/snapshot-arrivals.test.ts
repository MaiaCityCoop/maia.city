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

test('one advisory split needs two fresh proofs and leaves the dependent waiting', async () => {
	const group = [];
	for (let n = 20; n < 52; n++) group.push((await add(n)).id);
	const suspect = group[8];
	const waiting = await add(52, [suspect]);
	const first = await take();
	const original = await stream();
	const fresh = await add(53);
	await (await prepare(first.id)).finish(false);
	const [retry] = await sql(
		'select id::text,members::text[],isolated::text from delivery.take($1,$2)',
		[first.id, suspect]
	);
	expect(retry.members).toEqual(group.filter((id) => id !== suspect));
	expect(retry.isolated).toBe(suspect);
	expect((await stream()).verified).toBe(original.verified);
	expect(await take()).toBeUndefined();
	const green = await prepare(retry.id);
	await green.finish(true);
	const newcomer = await take();
	expect(newcomer.members).toEqual([fresh.id]);
	const next = await prepare(newcomer.id);
	await next.finish(true);
	const single = await take();
	expect(single.members).toEqual([suspect]);
	await (await prepare(single.id)).finish(false);
	expect((await stream()).verified).toBe(next.tip);
	expect(await take()).toBeUndefined();
	expect(
		await sql('select state from delivery.change where id=any($1) order by id', [
			[suspect, waiting.id]
		])
	).toEqual([{ state: 'failed' }, { state: 'ready' }]);
});

test('wrong hint cannot repeat or assign blame and a stale hint falls back to splitting', async () => {
	const group = [];
	for (let n = 60; n < 68; n++) group.push((await add(n)).id);
	const red = await take();
	await (await prepare(red.id)).finish(false);
	const hint = async (id: string, suspect: string) =>
		(
			await sql('select id::text,members::text[],isolated::text from delivery.take($1,$2)', [
				id,
				suspect
			])
		)[0];
	const retry = await hint(red.id, group[0]);
	expect(retry.members).toHaveLength(7);
	await (await prepare(retry.id)).finish(false);
	const alone = await hint(retry.id, group[1]);
	expect(alone.isolated).toBeNull();
	expect(alone.members).toEqual([group[0]]);
	await (await prepare(alone.id)).finish(true);
	const rest = await hint(red.id, group[2]);
	expect(rest.isolated).toBeNull();
	expect(rest.members).toHaveLength(3);
	await (await prepare(rest.id)).finish(false);
	const repeated = await hint(rest.id, rest.members[0]);
	expect(repeated.isolated).toBeNull();
	expect(repeated.members).toHaveLength(3);
});
