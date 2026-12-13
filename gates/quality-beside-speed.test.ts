import { expect, test } from 'bun:test';
import { activeGate } from '../test/helpers/active-gate';
import { gateDef } from '../test/helpers/fixtures';
import { historicalMain, seedVerdict } from '../test/helpers/historical';
import { queueFixture } from '../test/helpers/live-queue';
import { throughputLines } from '../src/lib/throughput';

const q = queueFixture('gate-quality');
test('a later green preserves failures and the card compares adjacent delivery windows', async () => {
	const { run, sql } = q;
	q.provide('forge', null);
	const end = Date.now() + 60_000;
	const to = new Date(end).toISOString(),
		from = new Date(end - 3_600_000).toISOString();
	const { intent } = await q.add(1);
	await q.expire((await q.take()).id);
	const red = await q.take();
	await (await q.prepare(red.id)).finish(false);
	await sql('update delivery.snapshot set finished_at=$1 where id=$2', [from, red.id]);
	const conflict = await q.add(2);
	await sql("select delivery.compose($1,$2,null,null,'{}')", [(await q.take()).id, [conflict.id]]);
	await q.add(3);
	await (await q.prepare((await q.take()).id)).finish(true);
	await sql("insert into claim (intent_id,holder,expires_at) values ($1,'lost',$2)", [
		intent,
		from
	]);

	// An unrelated historical revert and verdict cannot affect current delivery.
	await sql(
		`insert into trace(id,kind,title,actor) values(gen_random_uuid(),'note','PR #9 cleared: back to a worker','test')`
	);
	const gate = await activeGate(q.actors.admin, gateDef('gates/quality-red.test.ts'));
	await seedVerdict(
		q.ctx,
		{ gate_id: gate.id, def_hash: gate.def_hash, value: 0 },
		historicalMain('c'.repeat(40), 'history')
	);
	const m = await run('harness.metrics', { from, to });
	const quality = m.quality;
	expect(quality.before).toMatchObject({ failed: 0, conflicts: 0, expired: 0, expired_claims: 0 });
	expect(quality).toMatchObject({ failed: 1, conflicts: 1, expired: 1, expired_claims: 1 });
	expect(quality.rising).toEqual(
		expect.arrayContaining(['failed', 'conflicts', 'expired', 'expired_claims'])
	);
	expect(quality.source.length).toBeGreaterThan(0);
	expect(m.delivery).toMatchObject({
		verified: 1,
		observed: 0,
		failed: 1,
		conflicts: 1,
		expired: 1
	});
	const lines = throughputLines(m);
	expect(lines[0]).toBe('1 verified per hour · 0 observed live per hour');
	expect(lines[1]).toContain('1 failed batch · 1 conflict · 1 expired lease · 1 expired claim');
	const rising = lines[1].split('Up from previous window — ')[1];
	for (const name of ['failed batches', 'conflicts', 'expired leases', 'expired claims'])
		expect(rising).toContain(name);
	expect(lines.join(' ')).not.toMatch(/merged|revert|worker|red main/i);
});
