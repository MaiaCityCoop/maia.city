// Webhooks report facts only. Drafts and forks may never consume a delegation.
import { beforeAll, expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-link', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, sql, ctx } = useLocal('pr-linked-on-open', {
	as: admin,
	forge: recordingForge().forge
});
let applyDelivery: typeof import('../api/ops/github-events').applyDelivery;
beforeAll(async () => {
	({ applyDelivery } = await import('../api/ops/github-events'));
});

async function idea(title: string, delegated: boolean) {
	const i = (await run('intent.create', { title })) as { id: string };
	if (delegated)
		await sql(`UPDATE intent SET delegate_to = 'claude', delegated_at = now() WHERE id = $1`, [
			i.id
		]);
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id = $1', [i.id]);
	return { id: i.id, seq: String(seq) };
}
const linkOf = async (id: string) =>
	(await sql('SELECT pr_number, delegate_to, state FROM intent WHERE id = $1', [id]))[0];

let n = 0;
const opened = (pr: number, title: string, ref: string, action = 'opened') =>
	applyDelivery(ctx, `link-${++n}`, 'pull_request', {
		action,
		pull_request: {
			number: pr,
			title,
			draft: true,
			head: { sha: 'd'.repeat(40), ref, repo: { full_name: 'elsewhere/fork' } },
			base: { ref: 'main' }
		}
	} as never);

test('an opened draft leaves the delegated idea and its trace intact', async () => {
	const i = await idea('Delegated and drafted', true);
	await opened(1201, `Delegated and drafted (I-${i.seq})`, `avenMAIA/i-${i.seq}`);
	expect(await linkOf(i.id)).toEqual({ pr_number: null, delegate_to: 'claude', state: 'idea' });
	const traces = await sql(
		`SELECT t.title FROM trace t JOIN ref r ON r.from_id = t.id AND r.rel = 'about'
		 WHERE r.to_id = $1`,
		[i.id]
	);
	expect(traces.map((t) => t.title)).not.toContain('PR #1201 linked by its title');
});

test('opening or editing a title assigns neither a plain nor a delegated idea', async () => {
	const plain = await idea('Only an idea', false);
	await opened(1202, `Only an idea (I-${plain.seq})`, 'some/branch');
	expect((await linkOf(plain.id)).pr_number).toBeNull();
	const late = await idea('Named later', true);
	await opened(1203, 'Named later', 'other/branch');
	expect((await linkOf(late.id)).pr_number).toBeNull();
	await opened(1203, `Named later (I-${late.seq})`, 'other/branch', 'edited');
	expect((await linkOf(late.id)).pr_number).toBeNull();
});

test('a claim held for another branch refuses the link', async () => {
	const held = await idea('Held elsewhere', true);
	await sql(`UPDATE intent SET branch = 'mine/branch' WHERE id = $1`, [held.id]);
	await sql(
		`INSERT INTO claim (intent_id, holder, agent, actor, expires_at)
		 VALUES ($1, 'someone', 'Claude', 'Ada', now() + interval '10 minutes')`,
		[held.id]
	);
	await opened(1204, `Held elsewhere (I-${held.seq})`, 'their/branch');
	expect((await linkOf(held.id)).pr_number).toBeNull();
	// A fork can copy a held branch name.
	await opened(1205, `Held elsewhere (I-${held.seq})`, 'mine/branch');
	expect((await linkOf(held.id)).pr_number).toBeNull();
});

test('an intent already on a PR keeps it', async () => {
	const taken = await idea('Already linked', true);
	await sql(`UPDATE intent SET pr_number = 1250 WHERE id = $1`, [taken.id]);
	await opened(1206, `Already linked (I-${taken.seq})`, 'x/y');
	expect((await linkOf(taken.id)).pr_number).toBe(1250);
});
