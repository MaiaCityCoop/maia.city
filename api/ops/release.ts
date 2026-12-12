// Live binds the human's passkey to the cumulative review and attested artifact.
import * as z from 'zod';
import { assertApproved, REVIEW_MEMBERS } from './admission';
import { getForge } from '../forge';
import { transaction, inTransaction } from './tx';
import { issueReview, verifyReview } from './passkey';
import { defineOp, OpError, type OpContext } from './registry';
import { reviewed } from './release-review';
import { pendingSnapshot, signSnapshot } from './snapshot-sign';

const uuid = z.uuid();

async function withApproval<T>(
	ctx: OpContext,
	id: string,
	run: (t: OpContext, r: NonNullable<Awaited<ReturnType<typeof pendingSnapshot>>>) => Promise<T>
) {
	if (inTransaction(ctx)) throw new OpError(400, 'review_inside_transaction');
	const before = await pendingSnapshot(ctx);
	if (!before || before.id !== id) throw new OpError(404, 'no_pending_release');
	const [row] = await ctx.db.query<{ members: Parameters<typeof assertApproved>[1] }>(
		`select ${REVIEW_MEMBERS} as members`,
		[before.snapshot]
	);
	await assertApproved(getForge(), row.members);
	return transaction(ctx, async (t) => {
		const r = await pendingSnapshot(t, id);
		if (
			!r ||
			r.digest !== before.digest ||
			!(
				await t.db.query(`select 1 where ${REVIEW_MEMBERS}=$2::jsonb`, [
					r.snapshot,
					JSON.stringify(row.members)
				])
			).length
		)
			throw new OpError(400, 'stale_review');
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
		input: z.object({}),
		run: async (ctx) => {
			const r = await pendingSnapshot(ctx);
			return r ? { ...r.summary, intents: await reviewed(ctx, r.intents) } : null;
		}
	}),
	defineOp({
		name: 'release.challenge',
		kind: 'mutation',
		description:
			"A WebAuthn challenge for the pending release using the signer's own passkeys. Snapshots require the digest shown by release.pending. People only.",
		input: z.object({
			release: uuid,
			digest: z
				.string()
				.regex(/^[0-9a-f]{64}$/)
				.optional()
		}),
		run: (outer, { release, digest }) =>
			withApproval(outer, release, async (ctx, r) => {
				const options = await issueReview(ctx, r.digest, digest);
				const { nonce, challenge } = options;
				await ctx.db.query(
					`UPDATE delivery.release SET nonce = $2, challenge = $3, challenge_user = $4,
				   challenge_expires = now() + make_interval(secs => $5) WHERE id = $1`,
					[r.id, nonce, challenge, ctx.user.id, options.timeout / 1000]
				);
				return options;
			})
	}),
	defineOp({
		name: 'release.sign',
		kind: 'mutation',
		description:
			"Signs a pending release with the signer's passkey assertion over its challenge; then it may go live. People only.",
		input: z.object({ release: uuid, response: z.record(z.string(), z.unknown()) }),
		run: (ctx, { release, response }) =>
			withApproval(ctx, release, async (t, r) => {
				const credential = await verifyReview(t, r, response);
				return signSnapshot(t, r, credential, response);
			})
	})
];
