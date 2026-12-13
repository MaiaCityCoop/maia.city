import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';

const { run, sql, activate, start, signature } = liveRelease('gate-harness');
const intent = async (title: string) => (await run('intent.create', { title })).id;

test('only observed membership contributes elapsed time, including cumulative releases', async () => {
	const to = '2025-01-03T00:00:00Z';
	const from = '2025-01-02T00:00:00Z';
	const metrics = () => run('harness.metrics', { from, to });
	expect((await metrics()).delivery).toBeNull();
	await activate();
	const a = await start('c');
	await a.finish();
	const b = await start('d');
	await b.finish();
	const c = await start('e');
	await c.finish();
	await c.attest();
	await run('release.sign', await signature());
	for (const [member, hours] of [
		[a, 10],
		[b, 24],
		[c, 2]
	] as const)
		await sql("update intent set created_at=$2::timestamptz-$3*interval '1 hour' where id=$1", [
			member.id,
			from,
			hours
		]);
	expect((await metrics()).idea_to_live.count).toBe(0);
	await c.observe();
	await sql('update delivery.release set observed_at=$1 where snapshot=$2', [from, c.snapshot]);
	const m = await metrics();
	expect(m.delivery).toMatchObject({ observed: 3, releases: 1 });
	expect(m.idea_to_live).toEqual({ count: 3, median_hours: 10, p80_hours: 24 });
	await sql('update delivery.release set observed_at=$1 where snapshot=$2', [to, c.snapshot]);
	expect((await metrics()).idea_to_live.count).toBe(0);
});

const attempts = liveRelease('gate-attempts');

test('failed and expired batches remain visible after a later green', async () => {
	const { run, sql, activate, start, key } = attempts;
	await activate();
	const from = new Date(Date.now() - 1000).toISOString();
	const red = await start('f');
	await red.finish({ [key]: false }, undefined, [{ key, value: 0 }]);
	const next = await start('1');
	await sql("update delivery.snapshot set deadline=now()-interval '1 second' where id=$1", [
		next.snapshot
	]);
	const repair = await start('2');
	await repair.finish();
	const m = await run('harness.metrics', { from, to: new Date(Date.now() + 1000).toISOString() });
	expect(m.delivery).toMatchObject({ failed: 1, expired: 1, verified: 1, observed: 0 });
});

test('expired claims: leases that ran out while still held', async () => {
	const held = await intent('held');
	const freed = await intent('freed');
	for (const i of [held, freed]) {
		await sql(
			`INSERT INTO claim (intent_id, holder, agent, actor, token, claimed_at, expires_at)
			 VALUES ($1, $2, 'agent', 'Ada', 1, now() - interval '20 minutes', now() - interval '5 minutes')`,
			[i, i === held ? 'session-1' : null]
		);
	}
	const now = Date.now();
	const m = await run('harness.metrics', {
		from: new Date(now - 3_600_000).toISOString(),
		to: new Date(now + 3_600_000).toISOString()
	});
	expect(m.expired_claims).toBe(1);
});

test('the window defaults to the last 7 days', async () => {
	const m = await run('harness.metrics');
	expect(new Date(m.to).getTime() - new Date(m.from).getTime()).toBe(7 * 86_400_000);
});

test('empty and reversed windows are invalid', async () => {
	const from = '2025-01-03T00:00:00Z';
	for (const to of [from, '2025-01-02T00:00:00Z'])
		await expect(run('harness.metrics', { from, to })).rejects.toThrow('bad_window');
});
