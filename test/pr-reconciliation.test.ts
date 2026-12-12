import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';

let open: () => Promise<number>;
let calls = 0;
const { ctx, run, sql } = useLocal('pr-reconciliation', {
	forge: recordingForge({
		openPr: async () => {
			calls++;
			return open();
		}
	}).forge
});
async function setup(branch: string) {
	const { id: intent } = await run('intent.create', { title: 'Lease', state: 'working' });
	const {
		claim: { token }
	} = await run('intent.claim', { intent });
	await run('intent.update', { intent, branch });
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id=$1', [intent]);
	const input = { intent, title: `Lease (I-${seq})` };
	const request = () => run('intent.pr', input);
	const release = () => run('intent.release', { intent, token });
	const receipt = async () =>
		(await sql('SELECT pr_number FROM intent WHERE id=$1', [intent]))[0].pr_number;
	const row = async () =>
		(
			await sql('SELECT id,body,sent_at,error,parked_at FROM forge_outbox WHERE key=$1', [
				`pr:${branch}`
			])
		)[0];
	return { request, release, receipt, row, intent };
}
test('loss of lease during open preserves the receipt, never links or resends it', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { request, release, receipt, row, intent } = await setup('codex/transfer-in-flight');
	const before = calls;
	open = async () => {
		expect((await row()).error).toBe('unconfirmed');
		await release();
		await run('intent.claim', { intent });
		return 485;
	};
	expect((await request()).sent).toBe('queued');
	expect(await receipt()).toBeNull();
	const held = await row();
	expect(held).toMatchObject({ sent_at: null, error: 'unconfirmed: PR #485' });
	expect(held.parked_at).toBeTruthy();
	expect((await request()).sent).toBe('none');
	await Promise.all([drain(ctx), drain(ctx)]);
	expect(await row()).toEqual(held);
	expect(calls - before).toBe(1);
});
test('unknown acceptance survives a drain lease and a fresh request', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { request, receipt, row } = await setup('codex/ack-lost');
	const before = calls;
	open = async () => {
		throw Error('response lost');
	};
	expect((await request()).sent).toBe('queued');
	const held = await row();
	expect(held).toMatchObject({ sent_at: null, error: 'unconfirmed' });
	await sql('UPDATE forge_outbox SET not_before=now() WHERE id=$1', [held.id]);
	await drain(ctx);
	expect((await request()).sent).toBe('none');
	expect(await receipt()).toBeNull();
	expect(await row()).toEqual(held);
	expect(calls - before).toBe(1);
});
test('a stale queued request is held before network I/O and never recorded sent', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { transaction } = await import('../api/ops/tx');
	const { request, receipt, row, release } = await setup('codex/stale-before');
	const before = calls;
	open = async () => {
		throw Error('github /pulls: 403 refused');
	};
	expect((await request()).sent).toBe('queued');
	const prior = await row();
	expect((await request()).sent).toBe('queued');
	expect(
		(
			await run('intent.pr', {
				intent: prior.body.intent,
				title: prior.body.title,
				body: 'replacement'
			})
		).sent
	).toBe('none');
	expect(await row()).toEqual(prior);
	await sql('UPDATE forge_outbox SET not_before=now() WHERE id=$1', [prior.id]);
	await transaction(ctx, async (t) => {
		await drain(t);
	});
	expect(calls - before).toBe(1);
	await release();
	await drain(ctx);
	expect(await row()).toMatchObject({
		id: prior.id,
		body: prior.body,
		error: 'stale_before_send',
		sent_at: null
	});
	expect(await receipt()).toBeNull();
	expect(calls - before).toBe(1);
});
