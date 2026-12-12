// Live binds the human's passkey to the cumulative review and attested artifact.
import { createHash, randomBytes } from 'node:crypto';
import * as z from 'zod';
import { config } from '../config';
import { transaction } from './tx';
import { CHALLENGE_MS, passkeyOptions, verifyPasskey } from './passkey';
import { defineOp, OpError, type OpContext, one } from './registry';
import { reviewed } from './release-review';
import { pendingSnapshot, signSnapshot } from './snapshot-sign';

const uuid = z.uuid();

function challengeOf(digest: string, nonce: string) {
	return createHash('sha256')
		.update(Buffer.from(digest + nonce, 'hex'))
		.digest('base64url');
}

async function pendingRelease(ctx: OpContext, id: string) {
	const pending = await pendingSnapshot(ctx, id);
	if (!pending) throw new OpError(404, 'no_pending_release');
	return pending;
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
			transaction(outer, async (ctx) => {
				const r = await pendingRelease(ctx, release);
				if (digest !== r.digest) throw new OpError(400, 'stale_review');
				const nonce = randomBytes(16).toString('hex');
				const challenge = challengeOf(r.digest, nonce);
				const options = await passkeyOptions(ctx, challenge);
				await ctx.db.query(
					`UPDATE delivery.release SET nonce = $2, challenge = $3, challenge_user = $4,
				   challenge_expires = now() + make_interval(secs => $5) WHERE id = $1`,
					[r.id, nonce, challenge, ctx.user.id, CHALLENGE_MS / 1000]
				);
				return { ...options, digest: r.digest, nonce };
			})
	}),
	defineOp({
		name: 'release.sign',
		kind: 'mutation',
		description:
			"Signs a pending release with the signer's passkey assertion over its challenge; then it may go live. People only.",
		input: z.object({ release: uuid, response: z.record(z.string(), z.unknown()) }),
		run: (ctx, { release, response }) =>
			transaction(ctx, async (t) => {
				const r = await pendingRelease(t, release);
				if (
					!r.challenge ||
					!r.nonce ||
					r.challenge_user !== t.user.id ||
					!r.challenge_expires ||
					new Date(r.challenge_expires).getTime() <= Date.now() ||
					r.challenge !== challengeOf(r.digest, r.nonce)
				)
					throw new OpError(400, 'no_challenge: ask for a new one');
				const { key, newCounter } = await verifyPasskey(t, r.challenge, response, {
					expectedOrigin: config.signOrigins
				});
				await one(
					t.db.query(
						'UPDATE passkey SET counter=$2 WHERE id=$1 AND counter=$3 AND "userId"=$4 RETURNING id',
						[key.id, newCounter, key.counter, t.user.id]
					),
					'stale_passkey'
				);
				return signSnapshot(t, r, key.credentialID, response);
			})
	})
];
