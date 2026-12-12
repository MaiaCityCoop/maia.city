import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';
const { forge, posted, dispatched } = recordingForge();
const { ctx, run, sql } = useLocal('worker-ack', { forge });
test('pending and unconfirmed starts survive concurrent drains as evidence while valid work proceeds', async () => {
	const { drain, send } = await import('../api/ops/forge-outbox');
	const { id: intent } = await run('intent.create', { title: 'Recover manually' });
	await sql(
		`INSERT INTO forge_outbox(key,kind,adapter,body,task,error,parked_at,sent_at,not_before)
 SELECT 'fire:' || n,'fire','claudeTasks',jsonb_build_object('kind','fire','intent',$1::text,'text','original'),
 CASE WHEN n>1 THEN 'old-task' END,CASE WHEN n=2 THEN 'Reconcile lost acknowledgement' END,
 CASE WHEN n=2 THEN now()-interval '2 hours' END,CASE WHEN n=4 THEN now() END,now()-interval '2 hours'
 FROM generate_series(1,4) n`,
		[intent]
	);
	const rows = () => sql("select * from forge_outbox where kind='fire' order by key");
	const before = await rows();
	expect(before).toHaveLength(4);
	const check = {
		sha: 'b'.repeat(40),
		name: 'manual',
		conclusion: 'success',
		title: 'verified',
		summary: 'fixture'
	} as const;
	expect(await send(ctx, { kind: 'check', check })).toBe('sent');
	for (const result of await Promise.all([drain(ctx), drain(ctx), drain(ctx)]))
		expect(result).toMatchObject({ pending: 3, reconciliation: 3 });
	expect(await rows()).toEqual(before);
	expect(posted).toEqual([check]);
	expect(dispatched).toEqual([]);
	const { claim } = await run('intent.claim', { intent });
	expect(claim.token).toBeGreaterThan(0);
	expect(
		(await run('intent.get', { intent })).trace.some((r: { title: string }) =>
			r.title.startsWith('Cloud worker started')
		)
	).toBe(false);
});
