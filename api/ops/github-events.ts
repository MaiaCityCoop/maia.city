// I-220: GitHub tells us when a PR changes, instead of every open board asking it every 30 s.
// A signed webhook (api/routes/github.ts) names the PRs an event touches; their facts (conflict,
// review, queue, checks) are read once and stored in pr_facts, which the board follows as a live
// query, so a check turning green shows in seconds. I-254: no event wakes a workflow any more; the
// pipeline actor's survey (I-266, every 10 minutes) acts on promotions and refreshes every open PR,
// in case a delivery is lost. I-266: a pull_request delivery is a message to that PR's actor. I-259: each delivery also sweeps what it touched for stalled work, and
// one that says main moved reads and sweeps every open intent PR (a merge can make any conflict).
import { createHmac, timingSafeEqual } from 'node:crypto';
import * as z from 'zod';
import { config } from '../config';
import { getForge, type OpenPr, type PrFacts } from '../forge';
import { log } from '../log';
import { snapshotsActive } from './delivery';
import { linkPrByTitle } from './intents';
import './pr-actor';
import { defineOp, type OpContext } from './registry';
import { run, send } from './actors';
import { mainMoved, sweepStalled } from './stall-sweep';

/** GitHub's X-Hub-Signature-256: "sha256=" and the hex HMAC of the raw body. */
export function verifyGithub(secret: string | undefined, raw: string, header: string | null) {
	if (!secret || !header?.startsWith('sha256=')) return false;
	const want = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
	const got = Buffer.from(header.slice('sha256='.length));
	return got.length === want.length && timingSafeEqual(got, want);
}

type Payload = {
	action?: string;
	pull_request?: {
		number: number;
		/** I-256: names the intent at its end, "... (I-123)". */
		title?: string;
		head: { sha: string; ref: string; repo?: { full_name: string } | null };
		/** I-251: what live needs to switch auto-merge on. */
		base?: { ref: string };
		draft?: boolean;
		node_id?: string;
	};
	check_run?: { head_sha: string; pull_requests: { number: number; head: { ref: string } }[] };
	check_suite?: {
		head_sha: string;
		head_branch?: string | null;
		pull_requests: { number: number; head: { ref: string } }[];
	};
	sha?: string;
	/** A push's branch, "refs/heads/main". */
	ref?: string;
	workflow_run?: {
		head_sha?: string;
		conclusion?: string;
		name?: string;
		head_branch: string;
		event?: string;
	};
};

/** The PRs an event touches, each with the head it names when the payload says. */
export async function touched(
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
export async function refresh(
	ctx: OpContext,
	prs: { number: number; head?: string }[],
	closed: number[] = []
) {
	if (closed.length)
		await ctx.db.query('DELETE FROM pr_facts WHERE pr_number = ANY($1::int[])', [closed]);
	const open = prs.filter((p) => !closed.includes(p.number));
	const forge = getForge();
	if (!forge || !open.length) return 0;
	const facts = await forge.pulls(open.map((p) => p.number));
	const rows = open
		.filter((p) => facts[p.number])
		.map((p) => ({ pr_number: p.number, head_sha: p.head ?? null, facts: facts[p.number] }));
	await store(ctx, rows);
	return open.length;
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

/**
 * One delivery, already verified and claimed once by the route (I-308, api/inbound.ts): the PRs it
 * touches refreshed; a ready PR's auto-merge switched on. id names the delivery in logs only.
 */
export async function applyDelivery(ctx: OpContext, id: string, event: string, p: Payload) {
	log('info', 'github.delivery', { key: id, kind: event });
	const prs = await touched(ctx, event, p);
	const closed = p.pull_request && p.action === 'closed' ? [p.pull_request.number] : [];
	const refreshed = await refresh(ctx, prs, closed);
	// In snapshot mode GitHub only supplies PR facts. It cannot change an intent,
	// wake a worker, enable merging or promote a branch.
	if (await snapshotsActive(ctx))
		return { refreshed, closed: closed.length, merging: false, linked: null, labeled: 0 };
	const r = p.workflow_run;
	if (
		event === 'workflow_run' &&
		p.action === 'completed' &&
		r?.head_branch === 'main' &&
		r.event === 'push' &&
		r.conclusion === 'success' &&
		(r.name === 'Gates' || r.name === 'CI') &&
		r.head_sha &&
		/^[a-f0-9]{40}$/.test(r.head_sha)
	) {
		await (
			await import('./forge-outbox')
		).send(ctx, { kind: 'heal', action: { do: 'promote', to: 'next', sha: r.head_sha } });
	}
	const linked = await linkOnOpen(ctx, event, p);
	const merging = await switchAutoMerge(ctx, event, p);
	const labeled = await sweepAfter(ctx, event, p, prs);
	return { refreshed, closed: closed.length, merging, linked, labeled };
}

/**
 * I-259: a PR an event touched is swept at once (a failed run wakes its worker, I-285); when main moved, every open
 * intent PR is read again and swept, so one a merge made conflict wakes its worker without a schedule.
 */
async function sweepAfter(ctx: OpContext, event: string, p: Payload, prs: { number: number }[]) {
	if (mainMoved(event, p)) {
		await refreshOpen(ctx);
		return (await sweepStalled(ctx)).length;
	}
	return (
		await sweepStalled(
			ctx,
			prs.map((x) => x.number)
		)
	).length;
}

/** The pull_request actions after which the PR's title may name its intent anew. */
const LINK_ON = ['opened', 'reopened', 'edited'];

/**
 * I-256: live hears of a PR first, so it links the PR to the intent its title names right here,
 * seconds before a cloud worker boots and looks for it (cloud/worker.md); the first gate run's link
 * (api/ops/ci.ts) stays as the fallback for a lost delivery.
 */
async function linkOnOpen(ctx: OpContext, event: string, p: Payload) {
	const pr = p.pull_request;
	if (event !== 'pull_request' || !pr?.title || !LINK_ON.includes(p.action ?? '')) return null;
	const [linked] = await ctx.db.query('SELECT 1 FROM intent WHERE pr_number = $1', [pr.number]);
	if (linked) return null;
	return linkPrByTitle(ctx, pr.number, pr.title, pr.head.ref, "GitHub's pull_request delivery");
}

/**
 * I-251, I-266: a pull_request delivery is a message to the PR's actor (api/ops/pr-actor.ts), stepped
 * at once: a ready PR into main from this repository gets GitHub's auto-merge switched on as its
 * effect, through the outbox, in this same delivery. Says whether the PR's actor is merging.
 */
async function switchAutoMerge(ctx: OpContext, event: string, p: Payload) {
	const pr = p.pull_request;
	if (event !== 'pull_request' || !pr) return false;
	const key = String(pr.number);
	await send(ctx, {
		kind: 'pr',
		key,
		type: 'event',
		payload: {
			action: (p.action ?? '').slice(0, 40),
			draft: !!pr.draft,
			base: pr.base?.ref ?? '',
			head: pr.head.sha,
			node: pr.node_id ?? null,
			own: pr.head.repo?.full_name === config.github.repository
		}
	});
	await run(ctx, { budgetMs: 5_000, only: { kind: 'pr', key } });
	const [actor] = await ctx.db.query<{ state: string }>(
		`SELECT state FROM actor WHERE kind = 'pr' AND key = $1`,
		[key]
	);
	return actor?.state === 'merging';
}

/**
 * I-319: the fallback: every open PR's snapshot read again in one GitHub call (or the ones the
 * healing pass just read) and stored; the rows of PRs no longer open go.
 */
export async function refreshOpen(ctx: OpContext, read?: OpenPr[]) {
	const forge = getForge();
	const prs =
		read ??
		(await forge?.openPulls?.().catch((e: Error) => {
			log('warn', 'github.refresh_failed', { error: e });
			return null;
		}));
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
export const PRS_SQL = 'SELECT pr_number, facts FROM pr_facts ORDER BY pr_number';

export const githubOps = [
	defineOp({
		name: 'intent.live_prs',
		kind: 'query',
		description:
			"A live subscription to what each open PR waits on (conflict, review, queue, checks), kept current by GitHub's webhook.",
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: PRS_SQL, params: [] })
	})
];
