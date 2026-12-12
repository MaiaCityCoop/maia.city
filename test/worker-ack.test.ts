// I-439 #11. No provider idempotency key exists. Only a clear rejection can be retried.
import { afterEach, expect, test } from 'bun:test';
import { useLocal } from './helpers/local';

const { ctx, run, sql } = useLocal('worker-ack');
const row = async () =>
	(
		await sql(
			`select body,task,sent_at,parked_at is not null as held,error from forge_outbox where kind='fire' order by seq`
		)
	)[0];
const room = async () =>
	[...(await (await import('../api/ops/fire-tasks')).taskRoom(ctx)).values()].reduce(
		(a, b) => a + b,
		0
	);
const write = { kind: 'fire', intent: 'ack', text: 'start' } as const;

afterEach(async () => {
	(await import('../api/cloud-worker')).setFire(null);
	await sql('delete from forge_outbox');
});

test('lost acknowledgement commits one charge and keeps the original key, without claiming success', async () => {
	const { setFire } = await import('../api/cloud-worker');
	const { drain, send, enqueue } = await import('../api/ops/forge-outbox');
	const { id } = await run('intent.create', {
		title: 'Manual handoff after unknown worker response'
	});
	let starts = 0,
		during = 0;
	setFire(async () => {
		starts++;
		during = await room();
		throw Error('acknowledgement lost after acceptance');
	});
	const before = await room();
	await run('intent.delegate', { intent: id, to: 'claude' });
	const original = await row();
	expect(during).toBe(before - 1);
	expect(original).toMatchObject({ sent_at: null, held: true });
	expect(original.error).toContain('Reconcile');
	expect(original.task).toBeTruthy();
	expect(await room()).toBe(before - 1);
	const replay = { ...write, intent: id, text: 'replacement' };
	await sql("update forge_outbox set not_before=now()-interval '1 hour'");
	expect(await send(ctx, replay)).toBe('none');
	expect(await enqueue(sql, [{ write: replay }])).toEqual([]);
	await Promise.all([drain(ctx), drain(ctx)]);
	expect(starts).toBe(1);
	expect(await row()).toEqual(original);
	expect(
		(await run('intent.get', { intent: id })).trace.some((r: { title: string }) =>
			r.title.startsWith('Cloud worker started')
		)
	).toBe(false);
	const metrics = await run('harness.metrics', {
		from: new Date(Date.now() - 60000).toISOString(),
		to: new Date(Date.now() + 1000).toISOString()
	});
	for (const name of ['worker_fires_per_hour', 'claude_task_per_hour', 'claude_account_per_hour'])
		expect(metrics.ceilings.find((c: { name: string }) => c.name === name).used).toBe(1);
	const { claim } = await run('intent.claim', { intent: id });
	expect(claim.token).toBeGreaterThan(0);
	await sql("update forge_outbox set parked_at=now()-interval '61 minutes'");
	expect(await room()).toBe(before);
	await drain(ctx);
	expect(starts).toBe(1);
});

test('a database failure after acceptance leaves the committed reservation across later drains', async () => {
	const { setFire } = await import('../api/cloud-worker');
	const { send, drain } = await import('../api/ops/forge-outbox');
	let calls = 0;
	setFire(async () => {
		calls++;
	});
	const before = await room();
	await sql(
		`create function lose_receipt() returns trigger language plpgsql as $$begin raise exception 'receipt unavailable'; end $$`
	);
	await sql(
		'create trigger lose_receipt before update of sent_at on forge_outbox for each row execute function lose_receipt()'
	);
	await expect(send(ctx, write)).rejects.toThrow('receipt unavailable');
	await sql('drop trigger lose_receipt on forge_outbox');
	expect(await room()).toBe(before - 1);
	await sql('update forge_outbox set not_before=now()');
	await drain(ctx);
	expect(calls).toBe(1);
	expect(await row()).toMatchObject({ held: true, sent_at: null });
});

test('only explicit throttling hands off to another task, a 503 holds the next start', async () => {
	const { setFire } = await import('../api/cloud-worker');
	const { send, drain } = await import('../api/ops/forge-outbox');
	const calls: string[] = [];
	setFire(async (_, task) => {
		calls.push(task.id);
		if (calls.length === 1) throw Error('claude /fire: 429');
		if (calls.length > 2) throw Error('claude /fire: 503');
	});
	const before = await room();
	expect(await send(ctx, write)).toBe('sent');
	expect(calls).toHaveLength(2);
	expect(calls[0]).not.toBe(calls[1]);
	expect(await room()).toBe(before - 1);
	expect(await send(ctx, { ...write, intent: '503' })).toBe('queued');
	await sql('update forge_outbox set not_before=now()');
	await drain(ctx);
	expect(calls).toHaveLength(3);
	expect(await room()).toBe(before - 2);
});

test('a caller transaction cannot send before commit', async () => {
	const { transaction } = await import('../api/ops/tx');
	const { setFire } = await import('../api/cloud-worker');
	const { send } = await import('../api/ops/forge-outbox');
	let starts = 0;
	setFire(async () => {
		starts++;
	});
	await expect(
		transaction(ctx, async (t) => {
			await send(t, write);
			throw Error('rollback');
		})
	).rejects.toThrow('rollback');
	expect(starts).toBe(0);
	expect(await row()).toBeUndefined();
});

test('unconfirmed attempts consume the last minute and task slots without blocking manual work', async () => {
	const { config } = await import('../api/config');
	const { setFire } = await import('../api/cloud-worker');
	const { send, drain } = await import('../api/ops/forge-outbox');
	const { firesPerMinute, taskPerHour, tasks } = config.cloudWorker;
	const used = taskPerHour - 1;
	await sql(
		`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at, task)
 SELECT 'fire:history:' || t || ':' || g,'fire','claudeTasks','{}',
 CASE WHEN t = $3 AND g < $4 THEN now() ELSE now()-interval '30 minutes' END,t
 FROM unnest($1::text[]) t,generate_series(1,$2) g`,
		[tasks.map((t) => t.id), used, tasks[0].id, firesPerMinute]
	);
	const accepted: string[] = [];
	setFire(async (_text, t) => {
		accepted.push(t.id);
		throw Error('dropped');
	});
	expect(await room()).toBe(tasks.length);
	await send(ctx, write);
	expect(await room()).toBe(0);
	await send(ctx, { ...write, intent: 'next' });
	expect(accepted).toHaveLength(1);
	await sql(
		"update forge_outbox set sent_at=sent_at-interval '2 minutes', parked_at=parked_at-interval '2 minutes'"
	);
	expect(await room()).toBe(tasks.length - 1);
	await drain(ctx);
	expect(accepted).toHaveLength(2);
	expect(accepted[0]).not.toBe(accepted[1]);
});
