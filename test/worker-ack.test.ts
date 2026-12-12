import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';
const { forge, posted, dispatched } = recordingForge();
const { ctx, run, sql } = useLocal('worker-ack', { forge });
test('pending and unconfirmed starts survive concurrent drains as evidence while valid work proceeds', async () => {
	const { drain, send, enqueue } = await import('../api/ops/forge-outbox');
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
	await sql(
		`INSERT INTO forge_outbox(key,kind,adapter,body) VALUES ('mismatch','check','github','{"kind":"fire"}')`
	);
	await enqueue(ctx, sql, [{ write: { kind: 'check', check } }]);
	const view = async () => (await run('actor.flows')).outbox;
	expect(await view()).toMatchObject({
		waiting: 5,
		reconciliation: 4,
		adapters: expect.arrayContaining([expect.objectContaining({ adapter: 'github', waiting: 1 })])
	});
	expect(await send(ctx, { kind: 'check', check })).toBe('sent');
	for (const result of await Promise.all([drain(ctx), drain(ctx), drain(ctx)]))
		expect(result).toMatchObject({ pending: 4, reconciliation: 4 });
	expect(await view()).toMatchObject({
		waiting: 4,
		reconciliation: 4,
		adapters: expect.arrayContaining([expect.objectContaining({ adapter: 'github', waiting: 0 })])
	});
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

test('transactional drains leave PR requests untouched and retries preserve unresolved evidence', async () => {
	const { transaction } = await import('../api/ops/tx');
	const { queue, enqueue, drain, send } = await import('../api/ops/forge-outbox');
	for (const error of ['unconfirmed: PR #441', 'stale_before_send']) {
		const request = {
			kind: 'pr',
			branch: 'codex/manual-' + error.split(':')[0],
			title: 'Requested',
			body: 'Original',
			draft: true
		} as const;
		const id = await transaction(ctx, async (t) => {
			const id = await queue(t, request);
			expect(id).toBeTruthy();
			expect(await queue(t, request)).toBe(id);
			expect(await queue(t, { ...request, holder: 'another', token: 2 })).toBeNull();
			expect(
				await enqueue(t, (q, p) => t.db.query(q, p), [
					{ write: { ...request, body: 'Replacement' } }
				])
			).toEqual([]);
			const query = 'SELECT * FROM forge_outbox WHERE id=$1';
			const before = await t.db.query(query, [id]);
			await drain(t);
			expect(await t.db.query(query, [id])).toEqual(before);
			return id;
		});
		await sql(
			"UPDATE forge_outbox SET error=$2, parked_at=now(), not_before=now()-interval '1 minute' WHERE id=$1",
			[id, error]
		);
		const rows = () => sql('SELECT * FROM forge_outbox WHERE id=$1', [id]);
		const before = await rows();
		expect(await send(ctx, { ...request, body: 'Replacement' })).toBe('none');
		await drain(ctx);
		expect(await rows()).toEqual(before);
	}
});
