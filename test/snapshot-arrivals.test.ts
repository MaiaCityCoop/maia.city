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

test('unavailable heads retry alone without leaking into proof, dependencies or conflict counts', async () => {
	const lost = await add(100),
		conflict = await add(101),
		peer = await add(102),
		turned = await add(105);
	const dependent = await add(103, [lost.id]);
	const batch = await take(),
		fresh = await add(104);
	const excluded = [lost.id, conflict.id, turned.id];
	for (const invalid of [null, [null], [lost.id, lost.id], [peer.id], [dependent.id]]) {
		await expect(prepare(batch.id, excluded, invalid)).rejects.toThrow('invalid unavailable');
	}
	const proof = await prepare(batch.id, excluded, [lost.id]);
	// I-484: a refused member stays out like a conflict, but is no merge conflict in the rates.
	await sql('update delivery.snapshot set refused=$2 where id=$1', [batch.id, [turned.id]]);
	await proof.finish(true);
	expect(
		await sql(
			"select m->>'id' as id from jsonb_array_elements(delivery.members_through($1)) m where m->>'snapshot'=$1::bigint::text",
			[batch.id]
		)
	).toEqual([{ id: peer.id }]);
	const next = await take();
	expect(next.members).toEqual([fresh.id]);
	await (await prepare(next.id)).finish(true);
	for (const attempt of [2, 3]) {
		const single = await take();
		expect(single.members).toEqual([lost.id]);
		await sql("select delivery.compose($1,$2,null,null,'{}',$2)", [single.id, [lost.id]]);
		const [row] = await sql('select state,attempts,head from delivery.change where id=$1', [
			lost.id
		]);
		expect(row).toEqual({
			state: attempt === 3 ? 'paused' : 'ready',
			attempts: attempt,
			head: lost.head
		});
	}
	expect(await take()).toBeUndefined();
	expect(
		await sql('select state from delivery.change where id=any($1) order by id', [
			[conflict.id, dependent.id]
		])
	).toEqual([{ state: 'conflict' }, { state: 'ready' }]);
	expect(
		await sql(
			"select verified,conflicts from delivery.rates((select finished_at from delivery.snapshot where id=$1),'infinity')",
			[batch.id]
		)
	).toEqual([{ verified: 2, conflicts: 1 }]);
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

test('a refused revision keeps its reason and a new head replaces it (I-484)', async () => {
	const refused = await add(70);
	await sql(
		"update delivery.change set state='refused',reason='its check change for G-1 is looser' where id=$1",
		[refused.id]
	);
	expect(await sql('select state,reason from delivery.board where id=$1', [refused.id])).toEqual([
		{ state: 'refused', reason: 'its check change for G-1 is looser' }
	]);
	const fixed = await add(71, [], refused.intent);
	expect(
		await sql('select id::text,state from delivery.change where id=any($1) order by id', [
			[refused.id, fixed.id]
		])
	).toEqual([
		{ id: refused.id, state: 'superseded' },
		{ id: fixed.id, state: 'ready' }
	]);
});
