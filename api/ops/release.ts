// Live binds the human's passkey to the cumulative review and attested artifact.
import * as z from 'zod';
import { assertApproved } from './admission';
import { lockIntents } from './intent-edit';
import { transaction, inTransaction } from './tx';
import { issueReview, verifyReview } from './passkey';
import { defineOp, OpError, type OpContext } from './registry';
import { reviewed } from './release-review';
import { slowDelivery } from './delivery-time';
import { pendingSnapshot, signSnapshot } from './snapshot-sign';

const uuid = z.uuid();

async function withApproval<T>(
	ctx: OpContext,
	id: string,
	renew: boolean,
	run: (t: OpContext, r: NonNullable<Awaited<ReturnType<typeof pendingSnapshot>>>) => Promise<T>
) {
	if (inTransaction(ctx)) throw new OpError(400, 'review_inside_transaction');
	const before = await pendingSnapshot(ctx, undefined, renew);
	if (!before || before.id !== id) throw new OpError(404, 'no_pending_release');
	// A renewal belongs to a release that was already signed: its installation goes on.
	if (!renew) await assertApproved(ctx.ports.forge, before.reviewMembers);
	return transaction(ctx, async (t) => {
		// Whoever could make one of these approvals void waits, or was first and is seen here.
		await lockIntents(
			t,
			before.members.map((m) => m.intent)
		);
		const r = await pendingSnapshot(t, id, renew, before.approvals);
		if (!r || r.digest !== before.digest) throw new OpError(400, 'stale_review');
		return run(t, r);
	});
}

export const releaseOps = [
	defineOp({
		name: 'release.status',
		kind: 'query',
		description:
			'Latest signed snapshot receipt and deployment observation, optionally by candidate.',
		input: z.object({
			sha: z
				.string()
				.regex(/^[0-9a-f]{40}$/)
				.nullable()
				.default(null)
		}),
		run: async (ctx, { sha }) => {
			const [receipt] = await ctx.db.query(
				`SELECT r.snapshot::text,j.candidate,j.artifact,r.receipt,r.signed_at,r.observed
				FROM delivery.release r JOIN delivery.snapshot j ON j.id=r.snapshot
				WHERE r.receipt IS NOT NULL AND r.signed_at IS NOT NULL
				AND ($1::text IS NULL OR j.candidate=$1)
				ORDER BY r.snapshot DESC LIMIT 1`,
				[sha]
			);
			return receipt ?? {};
		}
	}),
	defineOp({
		name: 'release.pending',
		kind: 'query',
		description: 'Review the staged snapshot, its evidence, cumulative intents and gate changes.',
		input: z.object({ renew: z.boolean().default(false) }),
		run: async (ctx, { renew }) => {
			const r = await pendingSnapshot(ctx, undefined, renew);
			if (!r) return null;
			const slow = renew ? null : await slowDelivery(ctx);
			return { ...r.summary, slow, intents: await reviewed(ctx, r.intents) };
		}
	}),
	defineOp({
		name: 'release.challenge',
		kind: 'mutation',
		description:
			"A WebAuthn challenge for the pending release using the signer's own passkeys. Snapshots require the digest shown by release.pending. People only.",
		input: z.object({
			release: uuid,
			renew: z.boolean().default(false),
			digest: z
				.string()
				.regex(/^[0-9a-f]{64}$/)
				.optional()
		}),
		run: (outer, { release, digest, renew }) =>
			withApproval(outer, release, renew, async (ctx, r) => {
				const options = await issueReview(ctx, r.digest, digest);
				const { nonce, challenge } = options;
				const [issued] = await ctx.db.query(
					`UPDATE delivery.release SET
 renewal=CASE WHEN $6 THEN jsonb_build_object('nonce',$2::text,'challenge',$3::text,'expires',now()+make_interval(secs=>$5)) END,
 nonce=CASE WHEN $6 THEN nonce ELSE $2 END,
 challenge=CASE WHEN $6 THEN challenge ELSE $3 END,
 challenge_user=CASE WHEN $6 THEN challenge_user ELSE $4 END,
 challenge_expires=CASE WHEN $6 THEN challenge_expires ELSE now()+make_interval(secs=>$5) END
 WHERE id=$1 AND observed IS NULL AND
 ((NOT $6 AND receipt IS NULL) OR ($6 AND effects='unused' AND receipt=$7 AND signed_by=$4))
 RETURNING id`,
					[r.id, nonce, challenge, ctx.user.id, options.timeout / 1000, renew, r.supersedes ?? null]
				);
				if (!issued) throw new OpError(400, 'stale_review');
				return options;
			})
	}),
	defineOp({
		name: 'release.sign',
		kind: 'mutation',
		description:
			"Signs a pending release with the signer's passkey assertion over its challenge; then it may go live. People only.",
		input: z.object({
			release: uuid,
			renew: z.boolean().default(false),
			response: z.record(z.string(), z.unknown())
		}),
		run: (ctx, { release, response, renew }) =>
			withApproval(ctx, release, renew, async (t, r) => {
				const credential = await verifyReview(t, r, response);
				return signSnapshot(t, r, credential, response);
			})
	})
];
