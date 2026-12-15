import { wake } from './advance';
import { prOpened, type PrLink } from './intent-state';
import { transaction } from './tx';
import { reserveBranch } from './pr-ownership';
import { PrTargetMismatch } from '../forge-pr';
import { assertRevisionEditable, requireLiveDelivery } from './delivery';
import * as z from 'zod';
import { STATE_IN, HOLDABLE } from '../intent-lifecycle';
import { featureBranch, submitReviewed } from './submission';
import { AVAILABLE, canSend, queue, flush } from './forge-outbox';
import type { GithubWrite } from '../outbox';
import type { PrWrite } from '../forge';
import { heldBranch } from './gate-from-branch';
import { intentKey, intentId, editing, holderOf } from './intent-edit';
import { defineOp, OpError, type OpContext } from './registry';
import { refuseWorker } from './worker-sessions';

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
	const [current] = await ctx.db.query<{ pr_number: number | null }>(
		`SELECT pr_number FROM intent WHERE ${REQUESTED}`,
		[id, branch, holder, token]
	);
	return current;
}

export async function linkRequestedPr(
	ctx: OpContext,
	id: string,
	branch: string,
	number: number,
	holder: string,
	token: number,
	draft?: boolean
) {
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	return transaction(ctx, async (t) => {
		const [linked] = await t.db.query<PrLink>(
			`UPDATE intent SET pr_number=$5,updated_at=now() WHERE ${REQUESTED} AND (pr_number IS NULL OR pr_number=$5) RETURNING state,delegate_to`,
			[id, branch, holder, token, number]
		);
		if (linked && draft === false) await prOpened(t, id, number, linked);
		return !!linked;
	});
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
 WHERE id=$1 AND body=$2::jsonb AND sent_at IS NULL AND ${AVAILABLE} RETURNING id`,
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
	const current =
		intent &&
		holder &&
		token &&
		!w.files &&
		(await currentPrRequest(ctx, intent, w.branch, holder, token));
	if (!current || !intent || !holder || !token) {
		await mark('stale_before_send');
		throw Error('Stale PR request before send');
	}
	let number: number;
	try {
		number = await open({ ...w, expectPr: current.pr_number });
	} catch (e) {
		// A definite refusal can follow normal outbox backoff. Transport failure is ambiguous.
		if (e instanceof PrTargetMismatch) await mark('stale_before_send');
		else if (e instanceof Error && /^github \S+: (401|403|404|410|422|429)\b/.test(e.message))
			await mark(null);
		throw e;
	}
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	await mark(`unconfirmed: PR #${number}`);
	if (!(await linkRequestedPr(ctx, intent, w.branch, number, holder, token, w.draft)))
		throw Error('Lease or branch changed during PR open');
	return { number };
}

const revisionHash = z.string().regex(/^[0-9a-f]{40}$/);

export const intentPrOps = [
	defineOp({
		name: 'intent.submit',
		kind: 'mutation',
		description:
			'Manually admit the exact reviewed head of a claimed working intent to Live verification. Requires its own approved main PR. Repeating an identical submission returns its current revision_state. For a failed, conflicting or refused head, retry_base explicitly requests fresh verification after a different base turns green. Before first signature, pass the previous review digest in refresh_review to bind a replacement approval on the identical verified revision. Only for a closed unmerged PR, include replacement_pr with the newly approved PR number for the same branch and commit.',
		input: z.strictObject({
			intent: intentKey,
			head: revisionHash,
			retry_base: revisionHash.optional(),
			replacement_pr: z.number().int().positive().max(2147483647).optional(),
			refresh_review: z
				.string()
				.regex(/^[0-9a-f]{64}$/)
				.optional()
		}),
		run: async (ctx, i) => {
			requireLiveDelivery();
			await refuseWorker(ctx, 'submits');
			const id = await intentId(ctx, i.intent);
			const { branch, pr, token } = await heldBranch(ctx, id);
			const submitted = await submitReviewed(ctx, id, i, { branch, pr, token });
			await wake(ctx);
			return submitted;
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
			await canSend(ctx, { kind: 'pr' });
			const { branch, row } = await editing(ctx, i.intent, async (ctx, id) => {
				const { branch, seq, token } = await heldBranch(ctx, id);
				if (!featureBranch(branch))
					throw new OpError(400, `bad_input: no intent PR may come from "${branch}"`);
				const holder = holderOf(ctx);
				if (!new RegExp(`\\(I-${seq}\\)\\s*$`).test(i.title))
					throw new OpError(400, `bad_input: the title must end with "(I-${seq})"`);
				await assertRevisionEditable(ctx, id);
				await reserveBranch(ctx, id, branch);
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
