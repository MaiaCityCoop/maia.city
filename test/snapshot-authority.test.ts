import { expect, test } from 'bun:test';
import { REPOSITORY } from '../api/urls';
import { useLocal } from './helpers/local';
import { claims, recordingForge } from './helpers/fixtures';

const facts = { conflict: false, review: false, queued: false, checks: [] };
let opened = 0;
const recorder = recordingForge({
	pulls: async () => ({ 811: facts }),
	openPr: async () => 811 + opened++
});
const { ctx, ci, sql, run } = useLocal('snapshot-authority', { forge: recorder.forge });

test('Live accepts manual PR receipts and facts without admitting legacy CI or webhook transitions', async () => {
	const { applyDelivery } = await import('../api/ops/github-events');
	const { actorKind } = await import('../api/actors');
	const { github } = await import('../api/outbox/github');
	for (const kind of ['pr', 'pipeline', 'nightly']) expect(actorKind(kind)).toBeUndefined();
	expect(actorKind('thumbnails')).toBeDefined();
	for (const type of ['stalled', 'relaunch'])
		expect(type in actorKind('intent')!.messages).toBe(false);
	for (const kind of ['automerge', 'heal', 'survey', 'revert'])
		expect(kind in github.kinds).toBe(false);
	const policy = '1'.repeat(64),
		sha = '2'.repeat(40);
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [
		policy,
		'3'.repeat(64)
	]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [sha, policy]);
	const { id } = await run('intent.create', { title: 'Manual review', state: 'working' });
	const forged = crypto.randomUUID();
	const refused = { status: 400, code: 'delivery_state_owned' };
	for (const state of ['merged', 'proposal', 'shipping', 'live']) {
		await expect(
			run('intent.create', { id: forged, title: 'Fabricated release', state })
		).rejects.toMatchObject(refused);
		await expect(run('intent.move', { intent: id, state })).rejects.toMatchObject(refused);
	}
	expect(await sql('select id,state from intent where id in ($1,$2)', [id, forged])).toEqual([
		{ id, state: 'working' }
	]);
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id=$1', [id]);
	const branch = 'codex/manual';
	const {
		claim: { token }
	} = await run('intent.claim', { intent: id });
	await run('intent.update', { intent: id, branch });
	const title = 'Manual review (I-' + seq + ')';
	const pull_request = {
		number: 811,
		node_id: 'PR811',
		title,
		draft: false,
		base: { ref: 'main' },
		head: { sha, ref: branch, repo: { full_name: REPOSITORY } }
	};
	const lifecycle = async () =>
		(await sql('select state,pr_number from intent where id=$1', [id]))[0];
	expect(
		await applyDelivery(ctx, 'opened', 'pull_request', { action: 'opened', pull_request })
	).toEqual({ refreshed: 1, closed: 0 });
	expect(await lifecycle()).toEqual({ state: 'working', pr_number: null });
	expect(await sql('select facts from pr_facts where pr_number=811')).toEqual([{ facts }]);
	for (const name of ['CI', 'Gates'])
		await applyDelivery(ctx, name, 'workflow_run', {
			action: 'completed',
			workflow_run: {
				name,
				head_sha: sha,
				head_branch: 'main',
				event: 'push',
				conclusion: 'success'
			}
		});
	expect(await sql('select kind from forge_outbox')).toEqual([]);
	expect(await sql("select key from actor where kind='pr' and key='811'")).toEqual([]);
	const { holderOf } = await import('../api/ops/intents');
	const { linkRequestedPr } = await import('../api/ops/intent-pr');
	await linkRequestedPr(ctx, id, 'codex/old', 810, holderOf(ctx), token);
	expect((await lifecycle()).pr_number).toBeNull();
	expect(await run('intent.pr', { intent: id, title })).toMatchObject({ sent: 'sent' });
	expect(await lifecycle()).toEqual({ state: 'working', pr_number: 811 });
	await linkRequestedPr(ctx, id, branch, 812, holderOf(ctx), token);
	expect((await lifecycle()).pr_number).toBe(811);
	await expect(ci('state.merged', { pr: 811 }, claims.main(sha))).rejects.toThrow('unknown_op');
	await expect(ci('ci.passed', {}, claims.main(sha))).rejects.toThrow('unknown_op');
	await expect(ci('gate.plan', {}, claims.main(sha))).rejects.toThrow('unknown_op');
	await expect(ci('state.propose', { shas: [sha] }, claims.main(sha))).rejects.toThrow(
		'unknown_op'
	);
	await expect(ci('state.advance', { shas: [sha] }, claims.main(sha))).rejects.toThrow(
		'unknown_op'
	);
	await expect(ci('state.merged', { pr: 811 }, claims.main(sha))).rejects.toThrow('unknown_op');
	await applyDelivery(ctx, 'closed', 'pull_request', { action: 'closed', pull_request });
	expect(await sql('select facts from pr_facts where pr_number=811')).toEqual([]);
	expect(await lifecycle()).toEqual({ state: 'working', pr_number: 811 });
	expect(await sql("select kind from forge_outbox where kind<>'pr'")).toEqual([]);
	expect(await sql('select id from delivery.change')).toEqual([]);
});
