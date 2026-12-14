import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PrFacts } from '../forge';
import { log } from '../log';
import { type OpContext } from './registry';

/** GitHub's X-Hub-Signature-256: "sha256=" and the hex HMAC of the raw body. */
export function verifyGithub(secret: string | undefined, raw: string, header: string | null) {
	if (!secret || !header?.startsWith('sha256=')) return false;
	const want = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
	const got = Buffer.from(header.slice('sha256='.length));
	return got.length === want.length && timingSafeEqual(got, want);
}

// Signed deliveries update read-only board facts. Only intent.pr links receipts.
type Payload = {
	action?: string;
	pull_request?: { number: number; head: { sha: string } };
	check_run?: { head_sha: string; pull_requests: { number: number }[] };
	check_suite?: { head_sha: string; pull_requests: { number: number }[] };
	sha?: string;
	[field: string]: unknown;
};

/** The PRs an event touches, each with the head it names when the payload says. */
async function touched(
	ctx: OpContext,
	event: string,
	p: Payload
): Promise<{ number: number; head?: string }[]> {
	if (p.pull_request) return [{ number: p.pull_request.number, head: p.pull_request.head.sha }];
	const run = p.check_run ?? p.check_suite;
	if (run) return run.pull_requests.map((r) => ({ number: r.number, head: run.head_sha }));
	// A commit status names only its commit: the PRs whose head it is.
	if (event === 'status' && p.sha)
		return (
			await ctx.db.query<{ pr_number: number }>(
				'SELECT pr_number FROM pr_facts WHERE head_sha = $1',
				[p.sha]
			)
		).map((r) => ({ number: r.pr_number, head: p.sha }));
	return [];
}

/** Reads the facts of these PRs once and stores them; a closed PR's row goes. */
async function refresh(
	ctx: OpContext,
	prs: { number: number; head?: string }[],
	closed: number[] = []
) {
	if (closed.length)
		await ctx.db.query('DELETE FROM pr_facts WHERE pr_number = ANY($1::int[])', [closed]);
	const open = prs.filter((p) => !closed.includes(p.number));
	const forge = ctx.ports.forge;
	if (!forge || !open.length) return 0;
	const facts = await forge.pulls(open.map((p) => p.number));
	const rows = open
		.filter((p) => facts[p.number])
		.map((p) => ({ pr_number: p.number, head_sha: p.head ?? null, facts: facts[p.number] }));
	await store(ctx, rows);
	return rows.length;
}

/** Stores PR snapshots, one statement for them all (no query per item); a null head keeps the known one. */
async function store(
	ctx: OpContext,
	rows: { pr_number: number; head_sha: string | null; facts: PrFacts }[]
) {
	await ctx.db.query(
		`INSERT INTO pr_facts (pr_number, head_sha, facts)
		 SELECT r.pr_number, r.head_sha, r.facts FROM jsonb_to_recordset($1::jsonb)
		   AS r(pr_number int, head_sha text, facts jsonb)
		 ON CONFLICT (pr_number) DO UPDATE SET facts = excluded.facts, updated_at = now(),
		   head_sha = coalesce(excluded.head_sha, pr_facts.head_sha)`,
		[JSON.stringify(rows)]
	);
}

/** I-462: what live just read of one pull request itself, so nothing waits for the next webhook. */
export async function keepPr(ctx: OpContext, pr: number, head: string | null, facts: PrFacts) {
	if (facts.closed) {
		await ctx.db.query('DELETE FROM pr_facts WHERE pr_number = $1', [pr]);
		return;
	}
	const { approved: _approved, open: _open, ...kept } = facts;
	await store(ctx, [{ pr_number: pr, head_sha: head, facts: kept }]);
}

export async function applyDelivery(ctx: OpContext, id: string, event: string, p: Payload) {
	log('info', 'github.delivery', { key: id, kind: event });
	const prs = await touched(ctx, event, p);
	const closed = p.pull_request && p.action === 'closed' ? [p.pull_request.number] : [];
	const refreshed = await refresh(ctx, prs, closed);
	return { refreshed, closed: closed.length };
}

/** Refresh all open PR facts when a webhook was missed. */
export async function refreshOpen(ctx: OpContext) {
	const prs = await ctx.ports.forge?.openPulls().catch((e: Error) => {
		log('warn', 'github.refresh_failed', { error: e });
		return null;
	});
	if (!prs) return { open: 0, refreshed: 0 };
	await ctx.db.query(`DELETE FROM pr_facts WHERE pr_number <> ALL($1::int[])`, [
		prs.map((p) => p.number)
	]);
	const rows = prs.flatMap((p) =>
		p.facts ? [{ pr_number: p.number, head_sha: p.sha, facts: p.facts }] : []
	);
	await store(ctx, rows);
	return { open: prs.length, refreshed: rows.length };
}

/** I-220: the PR facts the board follows, pushed as they change. */
export const PRS_SQL = `SELECT i.id AS intent_id, p.pr_number, p.facts FROM pr_facts p
 JOIN intent i ON i.pr_number = p.pr_number`;
