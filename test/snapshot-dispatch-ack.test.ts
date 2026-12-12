import { inspect } from '../delivery/inspect';
import { expect, test } from 'bun:test';
import { queueFixture } from './helpers/live-queue';
import { recordingForge } from './helpers/fixtures';

const q = queueFixture('dispatch-ack');
const { sql, ctx } = q;

test('only an assigned dispatch can leave the pending outbox, including after a lost response', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { setForge } = await import('../api/forge');
	const { dispatchSnapshot } = await import('../api/ops/snapshot');
	const calls: string[] = [];
	const blockers = async () => (await inspect(ctx.db.pool)).blockers;
	setForge(
		recordingForge({
			dispatch: async ({ snapshot }) => {
				calls.push(snapshot);
				throw Error('lost workflow response');
			}
		}).forge
	);
	const load = async (id: string) =>
		(
			await sql(
				`select o.sent_at,o.error,o.parked_at,j.run_id,j.requested_at from forge_outbox o join delivery.snapshot j on o.key='snapshot:'||j.id where j.id=$1`,
				[id]
			)
		)[0];
	const compose = async () => {
		const { id } = await q.take();
		await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [
			id,
			id.padStart(40, 'f'),
			'4'.repeat(64)
		]);
		return id;
	};
	try {
		await q.add(1);
		const lost = await compose();
		expect(await drain(ctx)).toMatchObject({ sent: 0, failed: 1, pending: 1, reconciliation: 1 });
		expect(await blockers()).toMatchObject({
			awaitingReceipt: lost,
			uncertainDispatch: 1,
			staleDispatch: 0
		});
		const held = await load(lost);
		expect(held).toMatchObject({
			sent_at: null,
			error: 'unconfirmed: snapshot dispatch',
			run_id: null
		});
		expect(held.requested_at).toBeTruthy();
		expect(held.parked_at).toBeTruthy();
		// Simulate process death after the request but before recording a failure.
		await sql('update forge_outbox set not_before=now(),parked_at=null,error=null where key=$1', [
			'snapshot:' + lost
		]);
		expect(await blockers()).toMatchObject({
			awaitingReceipt: lost,
			uncertainDispatch: 0,
			staleDispatch: 0
		});
		expect(await drain(ctx)).toMatchObject({ sent: 0, pending: 1, reconciliation: 1 });
		expect((await load(lost)).sent_at).toBeNull();
		await q.expire(lost);
		const stale = await compose();
		await q.expire(stale);
		expect(await drain(ctx)).toMatchObject({ sent: 0, pending: 2, reconciliation: 2 });
		expect(await load(stale)).toMatchObject({
			sent_at: null,
			requested_at: null,
			error: 'stale_before_send'
		});
		expect(calls).toEqual([lost]);
		await q.add(2);
		const confirmed = await compose();
		expect(await dispatchSnapshot(ctx.db.pool, confirmed, async () => '551')).toBe(true);
		expect(await drain(ctx)).toMatchObject({ sent: 1, pending: 2, reconciliation: 2 });
		expect(await blockers()).toMatchObject({
			awaitingReceipt: null,
			uncertainDispatch: 1,
			staleDispatch: 1
		});
		expect((await load(confirmed)).sent_at).toBeTruthy();
		expect((await load(confirmed)).run_id).toBe('551');
		expect((await load(lost)).sent_at).toBeNull();
		expect(calls).toEqual([lost]);
	} finally {
		setForge(null);
	}
});
