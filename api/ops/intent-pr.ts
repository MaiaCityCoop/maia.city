import * as z from 'zod';
import { getForge } from '../forge';
import { STATE_IS, STATE_IN, HOLDABLE } from '../intent-lifecycle';
import { digest } from '../gates';
import { config, isPglite } from '../config';
import { NEED_REVISION, waitsOf } from './needs';
import { openTodos } from './open-work';
import { available, queue, flush } from './forge-outbox';
import type { GithubWrite } from '../outbox';
import type { PrWrite } from '../forge';
import { heldBranch } from './gate-from-branch';
import { editing, intentKey, holderOf, intentId } from './intents';
import { defineOp, OpError, type OpContext } from './registry';

const PROTECTED = new Set(['main', 'next', 'live']);

/** Only a feature branch may get an intent PR. */
const featureBranch = (b: string) => /^[\w][\w./-]*$/.test(b) && !PROTECTED.has(b);

// A queued request belongs to one lease, even if its owner reclaims the same branch.
const REQUESTED = `id=$1 AND branch=$2 AND ${STATE_IN('state', HOLDABLE)}
 AND EXISTS (SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$3 AND token=$4 AND expires_at>clock_timestamp() FOR SHARE)`;

async function currentPrRequest(
	ctx: OpContext,
	id: string,
	branch: string,
	holder: string,
	token: number
) {
	if (!featureBranch(branch) || !Number.isSafeInteger(token) || token <= 0) return false;
	const [current] = await ctx.db.query(`SELECT 1 FROM intent WHERE ${REQUESTED}`, [
		id,
		branch,
		holder,
		token
	]);
	return !!current;
}

export async function linkRequestedPr(
	ctx: OpContext,
	id: string,
	branch: string,
	number: number,
	holder: string,
	token: number
) {
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	const [linked] = await ctx.db.query(
		`UPDATE intent SET pr_number=$5,updated_at=now() WHERE ${REQUESTED} AND (pr_number IS NULL OR pr_number=$5) RETURNING id`,
		[id, branch, holder, token, number]
	);
	return !!linked;
}

/** Commit the reservation before opening a PR. A lost acknowledgement must survive a process restart. */
export async function deliverRequestedPr(
	ctx: OpContext,
	id: string,
	write: Extract<GithubWrite, { kind: 'pr' }>,
	open: (w: PrWrite) => Promise<number>
) {
	const { intent, holder, token, ...w } = write;
	const [reserved] = await ctx.db.query(
		`UPDATE forge_outbox SET error='unconfirmed', parked_at=clock_timestamp()
 WHERE id=$1 AND body=$2::jsonb AND sent_at IS NULL AND ${available()} RETURNING id`,
		[id, JSON.stringify(write)]
	);
	if (!reserved) throw Error('PR request superseded or reserved');
	const mark = async (reason: string | null) => {
		const [row] = await ctx.db.query(
			`UPDATE forge_outbox SET error=$2, parked_at=CASE WHEN $2::text IS NULL THEN NULL ELSE parked_at END
 WHERE id=$1 AND sent_at IS NULL AND error='unconfirmed' RETURNING id`,
			[id, reason]
		);
		if (!row) throw Error('PR reservation changed');
	};
	if (
		!intent ||
		!holder ||
		!token ||
		w.files ||
		!(await currentPrRequest(ctx, intent, w.branch, holder, token))
	) {
		await mark('stale_before_send');
		throw Error('Stale PR request before send');
	}
	let number: number;
	try {
		number = await open(w);
	} catch (e) {
		// A definite refusal can follow normal outbox backoff. Transport failure is ambiguous.
		if (e instanceof Error && /^github \S+: (401|403|404|410|422|429)\b/.test(e.message))
			await mark(null);
		throw e;
	}
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	await mark(`unconfirmed: PR #${number}`);
	if (!(await linkRequestedPr(ctx, intent, w.branch, number, holder, token)))
		throw Error('Lease or branch changed during PR open');
	return { number };
}

export const intentPrOps = [
	defineOp({
		name: 'intent.submit',
		kind: 'mutation',
		description:
			'Manually admit the exact reviewed head of a claimed working intent to Live verification. Requires its own approved main PR. Repeating an identical submission returns its current revision_state. A failed, paused or conflicting revision needs a newly reviewed head.',
		input: z.strictObject({ intent: intentKey, head: z.string().regex(/^[0-9a-f]{40}$/) }),
		run: async (ctx, i) => {
			if (!config.github.acceptSnapshots && !isPglite) throw new OpError(403, 'not_live');
			const id = await intentId(ctx, i.intent);
			const { branch, pr, token } = await heldBranch(ctx, id);
			if (!featureBranch(branch)) throw new OpError(400, 'bad_branch');
			if (!pr) throw new OpError(400, 'not_ready');
			// Read GitHub without holding a database lease lock. Recheck the PR and holder inside the edit.
			const forge = getForge();
			if (!forge) throw new OpError(400, 'no_forge');
			const approval = (await forge.pulls([pr], true))[pr]?.approved;
			if (!approval || approval.head !== i.head || approval.branch !== branch || !approval.review)
				throw new OpError(403, 'unreviewed_head');
			return editing(ctx, id, async (t, id) => {
				const [ready] = await t.db.query(
					`SELECT id FROM intent WHERE id=$1 AND branch=$2 AND pr_number=$3 AND ${STATE_IS('state', 'working')} AND needs_decision IS NULL FOR UPDATE`,
					[id, branch, pr]
				);
				if (!ready) throw new OpError(400, 'not_ready');
				if ((await waitsOf(t, [id])).get(id)?.length || (await openTodos(t, id)).length)
					throw new OpError(400, 'open_work');
				// A policy change must be reviewed before it joins the cumulative release.
				const [pending] = await t.db.query(
					'SELECT 1 FROM gate_change WHERE intent_id=$1 AND applied_at IS NULL LIMIT 1',
					[id]
				);
				if (pending) throw new OpError(400, 'policy_review_required');
				const deps = await t.db.query<{ id: string; level: string; revision: string | null }>(
					`
 SELECT n.need_id AS id,n.level,${NEED_REVISION}::text AS revision FROM intent_need n
 WHERE n.intent_id=$1 ORDER BY n.need_id`,
					[id]
				);
				if (deps.some((d) => d.revision === null)) throw new OpError(403, 'not_admitted');
				const review = digest('review', [id, pr, approval, deps]);
				const [previous] = await t.db.query<{ head: string; review: string; state: string }>(
					`SELECT head,review,state FROM delivery.change
 WHERE intent=$1 AND (head=$2 OR state IN ('ready','checking','verified'))
 ORDER BY (head=$2) DESC LIMIT 1 FOR UPDATE`,
					[id, i.head]
				);
				if (previous) {
					if (previous.head !== i.head) throw new OpError(400, 'revision_pinned');
					if (previous.review !== review || previous.state === 'superseded')
						throw new OpError(400, 'new_head_required');
				}
				const [row] = await t.db.query<{ revision: string }>(
					`SELECT delivery.admit($1,$2,$3,$5::bigint[])::text AS revision FROM delivery.stream
WHERE EXISTS(SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$4 AND token=$6 AND expires_at>clock_timestamp())`,
					[id, i.head, review, holderOf(t), deps.map((d) => d.revision), token]
				);
				if (!row) throw new OpError(403, 'not_admitted');
				return { ...row, head: i.head, review, revision_state: previous?.state ?? 'ready' };
			});
		}
	}),
	defineOp({
		name: 'intent.pr',
		kind: 'mutation',
		description:
			"Open or update the claimed branch's PR into main through Live. The title must end in (I-123) for that intent. Live links the returned PR number to the requested intent. Submit its approved head with intent.submit. Returns sent, queued or none.",
		input: z.object({
			intent: intentKey,
			title: z.string().min(1).max(256),
			body: z.string().max(60_000).default(''),
			draft: z.boolean().default(false)
		}),
		run: async (ctx, i) => {
			const { branch, row } = await editing(ctx, i.intent, async (ctx, id) => {
				const { branch, seq, token } = await heldBranch(ctx, id);
				if (!featureBranch(branch))
					throw new OpError(400, `bad_input: no intent PR may come from "${branch}"`);
				const holder = holderOf(ctx);
				if (!new RegExp(`\\(I-${seq}\\)\\s*$`).test(i.title))
					throw new OpError(400, `bad_input: the title must end with "(I-${seq})"`);
				const row = await queue(ctx, {
					kind: 'pr',
					holder,
					token,
					intent: id,
					branch,
					title: i.title,
					body: i.body,
					draft: i.draft
				});
				return { row, branch };
			});
			return { sent: await flush(ctx, row), branch };
		}
	})
];
