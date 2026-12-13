// Live accepts a receipt only for the requesting holder and branch.
import { expect, test } from 'bun:test';
import { ada, bob } from '../test/helpers/brain';
import { useLocal } from '../test/helpers/local';
import { recordingForge } from '../test/helpers/fixtures';

let opened = 0;
let refuse = false;
const { run, sql, ctx } = useLocal('pr-link-holder', {
	as: ada,
	forge: recordingForge({
		openPr: async () => {
			if (refuse) throw Error('temporary outage');
			return 7000 + ++opened;
		}
	}).forge
});
async function create() {
	const { id } = await run('intent.create', { title: 'Holder', state: 'working' });
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id=$1', [id]);
	return { intent: id, title: 'Holder (I-' + seq + ')' };
}
const pr = async (id: string) =>
	(await sql('select pr_number from intent where id=$1', [id]))[0].pr_number;

test('a session cannot take a held branch or request a PR on behalf of its holder', async () => {
	const input = await create();
	await run('intent.claim', input);
	await run('intent.update', { intent: input.intent, branch: 'codex/ada' });
	await expect(
		run('intent.update', { intent: input.intent, branch: 'codex/bob' }, bob)
	).rejects.toThrow('claimed');
	await expect(run('intent.pr', input, bob)).rejects.toThrow(/claimed|not_holder/);
	expect(await pr(input.intent)).toBeNull();
	expect((await run('intent.pr', input)).sent).toBe('sent');
	expect(await pr(input.intent)).toBe(7001);
});

test('missing branch and missing claim both fail closed', async () => {
	const input = await create();
	await expect(run('intent.pr', input)).rejects.toThrow('not_holder');
	await run('intent.claim', input);
	await expect(run('intent.pr', input)).rejects.toThrow('no branch');
	expect(await pr(input.intent)).toBeNull();
});

test('a late receipt cannot follow a claim transfer, overwrite a manual PR or refer to another branch', async () => {
	const { linkRequestedPr } = await import('../api/ops/intent-pr');
	const { intent } = await create();
	const {
		claim: { token }
	} = await run('intent.claim', { intent });
	const branch = 'codex/transfer';
	await run('intent.update', { intent, branch });
	await linkRequestedPr(ctx, intent, 'codex/other', 10, ada.session, token);
	expect(await pr(intent)).toBeNull();
	await run('intent.release', { intent, token });
	const other = await run('intent.claim', { intent }, bob);
	await linkRequestedPr(ctx, intent, branch, 11, ada.session, token);
	expect(await pr(intent)).toBeNull();
	await run('intent.update', { intent, branch, pr_number: 12 }, bob);
	await linkRequestedPr(ctx, intent, branch, 13, bob.session, other.claim.token);
	expect(await pr(intent)).toBe(12);
});

test('queued writes and late receipts cannot follow a fresh lease of the very same session', async () => {
	const { drain } = await import('../api/ops/forge-outbox');
	const { linkRequestedPr } = await import('../api/ops/intent-pr');
	const input = await create(),
		{ intent } = input,
		branch = 'codex/reclaim';
	const {
		claim: { token }
	} = await run('intent.claim', { intent });
	await run('intent.update', { intent, branch });
	refuse = true;
	try {
		expect((await run('intent.pr', input)).sent).toBe('queued');
	} finally {
		refuse = false;
	}
	const key = 'pr:' + branch;
	const [{ body }] = await sql('SELECT body FROM forge_outbox WHERE key=$1 AND sent_at IS NULL', [
		key
	]);
	expect(body).toMatchObject({ intent, branch, holder: ada.session, token });
	await run('intent.release', { intent, token });
	const next = await run('intent.claim', { intent });
	expect(next.claim.token).toBeGreaterThan(token);
	await sql('UPDATE forge_outbox SET not_before=now() WHERE key=$1', [key]);
	const before = opened;
	await drain(ctx);
	expect(opened).toBe(before);
	const audit = () => sql('SELECT body, error, sent_at FROM forge_outbox WHERE key=$1', [key]);
	expect(await audit()).toEqual([{ body, error: 'unconfirmed', sent_at: null }]);
	await linkRequestedPr(ctx, intent, branch, 999, ada.session, token);
	expect(await pr(intent)).toBeNull();
	expect((await run('intent.pr', input)).sent).toBe('none');
	expect(opened).toBe(before);
	expect(await audit()).toEqual([{ body, error: 'unconfirmed', sent_at: null }]);
	// The held branch cannot be resent. Unrelated requests remain available.
	await expect(run('intent.update', { intent, branch: 'codex/abandon' })).rejects.toThrow(
		'pr_pending'
	);
	const independent = await create();
	await run('intent.claim', independent);
	await run('intent.update', { intent: independent.intent, branch: 'codex/independent' });
	expect((await run('intent.pr', independent)).sent).toBe('sent');
	expect(opened).toBe(before + 1);
	expect(await pr(independent.intent)).toBe(7000 + opened);
	expect(await pr(intent)).toBeNull();
	expect(await audit()).toEqual([{ body, error: 'unconfirmed', sent_at: null }]);
});
