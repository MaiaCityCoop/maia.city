import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
const { sql } = useLocal('snapshot-recovery');

test('hung verification expires and releases unrelated work, stale dispatch cannot own the retry', async () => {
	const runner = '1'.repeat(40),
		policy = '2'.repeat(64),
		candidate = '3'.repeat(40),
		manifest = '4'.repeat(64);
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [
		runner,
		policy
	]);
	const admit = async (head: string) =>
		(
			await sql('select delivery.admit($1,$2,$3)::text as id', [crypto.randomUUID(), head, policy])
		)[0].id;
	const take = async () => (await sql('select id::text,members::text[] from delivery.take()'))[0];
	const stale = await admit('5'.repeat(40));
	const first = await take();
	expect(first.members).toEqual([stale]);
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [first.id, candidate, manifest]);
	const fresh = await admit('6'.repeat(40));
	expect((await take()).id).toBeNull();
	await sql("update delivery.snapshot set deadline=now()-interval '1 second' where id=$1", [
		first.id
	]);
	const next = await take();
	expect(next.members).toEqual([fresh]);
	expect(await sql('select state from delivery.snapshot where id=$1', [first.id])).toEqual([
		{ state: 'expired' }
	]);
	await expect(sql("select delivery.assign($1,'12')", [first.id])).rejects.toThrow(
		'invalid assignment'
	);
	await expect(
		sql("select delivery.compose($1,'{}',$2,$3,'{}')", [first.id, candidate, manifest])
	).rejects.toThrow('stale snapshot');
	expect(await sql('select active::text,verified from delivery.stream')).toEqual([
		{ active: next.id, verified: runner }
	]);
	expect(await sql('select state, attempts from delivery.change where id=$1', [stale])).toEqual([
		{ state: 'ready', attempts: 1 }
	]);
});
