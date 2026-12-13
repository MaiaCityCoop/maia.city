import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { activate } from './helpers/verified-batch';
import { useLocal } from './helpers/local';

const approved = {
	branch: 'codex/send-before-admission',
	head: '4'.repeat(40),
	review: 'approval'
};
let open: (write: import('../api/forge').PrWrite) => Promise<number>;
const recorder = recordingForge({
	pulls: async () => ({
		72: {
			conflict: false,
			review: false,
			queued: false,
			checks: [],
			approved
		}
	}),
	openPr: (write) => open(write)
});
const { ctx, run, sql, actors } = useLocal('pr-reconciliation', { forge: recorder.forge });
const { attempted } = recorder;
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
	const rows = () =>
		sql('SELECT id,body,sent_at,error,parked_at FROM forge_outbox WHERE key=$1 ORDER BY seq', [
			'pr:' + branch
		]);
	const row = async () => (await rows())[0];
	const retryAsNewHolder = async () => {
		const { claim } = await run('intent.claim', { intent }, actors.agent);
		expect(claim.token).toBeGreaterThan(token);
		return (await run('intent.pr', input, actors.agent)).sent;
	};
	return { request, release, receipt, row, rows, retryAsNewHolder, intent };
}
test('the PR send and admission exclude each other until the receipt is linked', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	await activate(sql);
	const { branch, head } = approved;
	const { request, intent, row } = await setup(branch);
	await run('intent.update', { intent, pr_number: 72 });
	const submit = () => run('intent.submit', { intent, head });
	const before = attempted.length;
	open = async () => {
		throw Error('github /pulls: 403 refused');
	};
	expect((await request()).sent).toBe('queued');
	const pending = await row();
	await run('intent.update', { intent, branch, pr_number: 72, title: 'Still ours' });
	for (const patch of [{ pr_number: 73 }, { pr_number: null }, { branch: 'codex/changed' }]) {
		await expect(run('intent.update', { intent, ...patch })).rejects.toThrow('pr_pending');
	}

	await expect(submit()).rejects.toThrow('pr_pending');
	expect(await row()).toEqual(pending);
	expect(attempted.length - before).toBe(1);
	open = async () => {
		expect((await row()).error).toBe('unconfirmed');
		await expect(submit()).rejects.toThrow('pr_pending');
		expect(await sql('select id from delivery.change where intent=$1', [intent])).toEqual([]);
		return 72;
	};
	await sql('UPDATE forge_outbox SET not_before=now() WHERE id=$1', [pending.id]);
	await drain(ctx);
	const sent = await row();
	expect(sent.sent_at).toBeTruthy();
	const other = await setup(branch);
	await expect(run('intent.update', { intent: other.intent, pr_number: 83 })).rejects.toThrow(
		'revision_pinned'
	);
	await run('intent.update', { intent: other.intent, branch: 'codex/other', pr_number: 83 });
	await expect(run('intent.update', { intent: other.intent, branch })).rejects.toThrow(
		'revision_pinned'
	);
	await run('intent.update', { intent: other.intent, branch, pr_number: null });

	await expect(other.request()).rejects.toThrow('revision_pinned');
	expect(await other.receipt()).toBeNull();
	expect(await row()).toEqual(sent);
	expect(attempted.slice(before).map((w) => w.expectPr)).toEqual([72, 72]);
	const { revision } = await submit();
	for (const state of ['ready', 'checking']) {
		if (state === 'checking') await sql('select id from delivery.take()');
		expect(await sql('select state from delivery.change where id=$1', [revision])).toEqual([
			{ state }
		]);
		await expect(request()).rejects.toThrow('revision_pinned');
		await expect(other.request()).rejects.toThrow('revision_pinned');
		expect(await row()).toEqual(sent);
		expect(
			await sql('select id from forge_outbox where key=$1 and sent_at is null', ['pr:' + branch])
		).toEqual([]);
		expect(attempted.slice(before).map((w) => w.expectPr)).toEqual([72, 72]);
	}
});
test('loss of lease during open preserves the receipt, never links or resends it', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { request, release, receipt, row, intent } = await setup('codex/transfer-in-flight');
	const before = attempted.length;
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
	await expect(run('intent.update', { intent, pr_number: 485 })).rejects.toThrow('pr_pending');
	await expect(run('intent.update', { intent, branch: 'codex/abandon' })).rejects.toThrow(
		'pr_pending'
	);

	expect(held.parked_at).toBeTruthy();
	expect((await request()).sent).toBe('none');
	await Promise.all([drain(ctx), drain(ctx)]);
	expect(await row()).toEqual(held);
	expect(attempted.slice(before).map((w) => w.expectPr)).toEqual([null]);
});
test('unknown acceptance survives a drain lease and a fresh request', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { request, receipt, row, rows, release, retryAsNewHolder } = await setup('codex/ack-lost');
	const before = attempted.length;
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
	await release();
	expect(await retryAsNewHolder()).toBe('none');
	expect(await rows()).toEqual([held]);
	expect(attempted.length - before).toBe(1);
});
test('a stale queued request is held before network I/O and never recorded sent', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { transaction } = await import('../api/ops/tx');
	const { request, receipt, row, release, rows, retryAsNewHolder } =
		await setup('codex/stale-before');
	const before = attempted.length;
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
	expect(attempted.length - before).toBe(1);
	await release();
	await drain(ctx);
	const stale = await row();
	expect(stale).toMatchObject({
		id: prior.id,
		body: prior.body,
		error: 'stale_before_send',
		sent_at: null
	});
	expect(await receipt()).toBeNull();
	expect(attempted.length - before).toBe(1);
	open = async () => 486;
	expect(await retryAsNewHolder()).toBe('sent');
	await drain(ctx);
	const history = await rows();
	expect(history).toHaveLength(2);
	expect(history[0]).toEqual(stale);
	expect(history[1].id).not.toBe(prior.id);
	expect(history[1].body).toMatchObject({
		branch: prior.body.branch,
		holder: actors.agent.session
	});
	expect(history[1].sent_at).toBeTruthy();
	expect(await receipt()).toBe(486);
	expect(attempted.length - before).toBe(2);
});

test('PR identity changed at GitHub stops at lookup and leaves the original link intact', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { openOrUpdatePr } = await import('../api/forge-pr');
	const { intent, request, receipt, row } = await setup('codex/target-mismatch');
	await run('intent.update', { intent, pr_number: 73 });
	const methods: string[] = [];
	open = (write) =>
		openOrUpdatePr(
			async (method) => {
				methods.push(method);
				return [{ number: 74, node_id: 'changed', draft: false }];
			},
			'owner/repo',
			write
		);
	expect((await request()).sent).toBe('none');
	const held = await row();
	expect(held).toMatchObject({ sent_at: null, error: 'stale_before_send' });
	expect(held.parked_at).toBeTruthy();
	await drain(ctx);
	expect(await row()).toEqual(held);
	expect(await receipt()).toBe(73);
	expect(methods).toEqual(['GET']);
});

test('readiness refusal after a successful PATCH never replays metadata', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { githubPrCall, openOrUpdatePr } = await import('../api/forge-pr');
	const branch = 'codex/partial-ready';
	const { intent, request, row } = await setup(branch);
	await run('intent.update', { intent, pr_number: 75 });
	const repo = 'owner/repo';
	const ref = (ref: string) => ({ ref, repo: { full_name: repo } });
	const pr = {
		number: 75,
		node_id: 'p',
		state: 'open',
		draft: true,
		base: ref('main'),
		head: ref(branch)
	};
	const writes: string[] = [];
	const call = githubPrCall(async (method, path) => {
		if (method === 'GET') return [pr];
		writes.push(method + ' ' + path);
		if (path === '/graphql') throw Error('github /graphql: 403 refused');
		return pr;
	});
	open = (write) => openOrUpdatePr(call, repo, write);
	expect((await request()).sent).toBe('queued');
	const held = await row();
	expect(held).toMatchObject({ sent_at: null, error: 'unconfirmed' });
	await sql('UPDATE forge_outbox SET not_before=now() WHERE id=$1', [held.id]);
	await drain(ctx);
	expect((await request()).sent).toBe('none');
	expect(await row()).toEqual(held);
	expect(writes).toEqual(['PATCH /repos/owner/repo/pulls/75', 'POST /graphql']);
});
