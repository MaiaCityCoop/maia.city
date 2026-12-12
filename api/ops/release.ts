// I-11: the one human step before live. CI opens a release when next passes (state.propose);
// a person signs it with their passkey from the Proposal column; the promotion workflow and
// the live deploy read the signed record (/release/...). Agents never sign.
import { createHash, randomBytes } from 'node:crypto';
import * as z from 'zod';
import { log } from '../log';
import { config } from '../config';
import { RELEASE_CHECK_NAME } from '../forge';
import { STATE_IS } from '../intent-lifecycle';
import { inTransaction, transaction } from './tx';
import { drain, enqueue, send, type Write } from './forge-outbox';
import { appendTrace, moveIntent } from './intents';
import { CHALLENGE_MS, passkeyOptions, verifyPasskey } from './passkey';
import { defineOp, OpError, type OpContext, one } from './registry';
import { reviewed, type Shown } from './release-review';

import { snapshotsActive } from './delivery';
import { pendingSnapshot, signSnapshot } from './snapshot-sign';

const uuid = z.uuid();

type Release = {
	id: string;
	seq: string;
	next_sha: string;
	intents: string[];
	digest: string;
	state: string;
	nonce: string | null;
	challenge: string | null;
	challenge_user: string | null;
	challenge_expires: string | null;
};

/** What a signature covers: the release, the next commit and each intent with its merge commit. */
async function digestOf(ctx: OpContext, id: string, nextSha: string, intents: string[]) {
	const rows = await ctx.db.query<{ id: string; merge_sha: string | null }>(
		'SELECT id, merge_sha FROM intent WHERE id = ANY($1::uuid[]) ORDER BY id',
		[intents]
	);
	// I-14: the one signature covers the gate changes the intents carry, too.
	const gates = await ctx.db.query(
		`SELECT gate_id, def_hash FROM gate_change
		 WHERE intent_id = ANY($1::uuid[]) AND applied_at IS NOT NULL ORDER BY intent_id, gate_id`,
		[intents]
	);
	const canonical = JSON.stringify({ release: id, next_sha: nextSha, intents: rows, gates });
	return createHash('sha256').update(canonical).digest('hex');
}

/** The WebAuthn challenge for a digest and nonce: SHA-256 over both, base64url. */
export function challengeOf(digest: string, nonce: string) {
	const bytes = Buffer.concat([Buffer.from(digest, 'hex'), Buffer.from(nonce, 'hex')]);
	return createHash('sha256').update(bytes).digest('base64url');
}

/**
 * Opens the release for a green next commit: every intent in Proposal, an older unsigned
 * release replaced. Called by state.propose (CI) after it moved the tested intents.
 */
export async function openRelease(ctx: OpContext, nextSha: string) {
	if (await snapshotsActive(ctx)) throw new OpError(400, 'snapshot_authority');
	const intents = (
		await ctx.db.query<{ id: string }>(
			`SELECT id FROM intent WHERE ${STATE_IS('state', 'proposal')} ORDER BY seq`
		)
	).map((r) => r.id);
	if (!intents.length) return null;
	await ctx.db.query(`UPDATE release SET state = 'superseded' WHERE state = 'pending'`);
	const id = crypto.randomUUID();
	await ctx.db.query(
		'INSERT INTO release (id, next_sha, intents, digest) VALUES ($1, $2, $3, $4)',
		[id, nextSha, intents, await digestOf(ctx, id, nextSha, intents)]
	);
	return id;
}

/** I-181: every column of a release row, named (no SELECT *). */
const RELEASE_ROW =
	'id, seq, next_sha, intents, digest, state, nonce, challenge, challenge_user, challenge_expires, signed_by, signer_name, credential_id, assertion, signed_at, created_at';

async function pendingRelease(ctx: OpContext, id: string) {
	if (await snapshotsActive(ctx, true)) {
		const snapshot = await pendingSnapshot(ctx, id);
		if (!snapshot) throw new OpError(404, 'no_pending_release');
		return snapshot;
	}
	const r = await one(
		ctx.db.query<Release>(
			`SELECT ${RELEASE_ROW} FROM release WHERE id = $1 AND state = 'pending'`,
			[id]
		),
		'no_pending_release'
	);
	return r;
}

const STATUS_COLUMNS = `r.id, 'R-' || r.seq AS name, r.next_sha, r.state, r.digest, r.nonce, r.signer_name AS signed_by,
	r.signed_at, r.credential_id, r.assertion,
	(SELECT coalesce(json_agg(json_build_object('id', i.id, 'name', 'I-' || i.seq, 'title', i.title,
	        'merge_sha', i.merge_sha, 'pr_number', i.pr_number, 'gates',
	        (SELECT coalesce(json_agg(json_build_object('name', 'G-' || g.seq, 'title', g.title, 'change',
	                CASE WHEN c.def_hash IS NULL THEN 'retired' WHEN c.prev_state = 'draft' THEN 'new'
	                     ELSE 'changed' END) ORDER BY g.seq), '[]')
	           FROM gate_change c JOIN gate g ON g.id = c.gate_id
	          WHERE c.intent_id = i.id AND c.applied_at IS NOT NULL)) ORDER BY i.seq), '[]')
	   FROM intent i WHERE i.id = ANY(r.intents)) AS intents`;

/** The signed release for a next commit, for the deploy check and anyone verifying it. */
export async function releaseStatus(ctx: OpContext, sha: string | null) {
	const [r] = await ctx.db.query<Record<string, unknown>>(
		`SELECT ${STATUS_COLUMNS} FROM release r
		 WHERE r.state = 'signed' AND ($1::text IS NULL OR r.next_sha = $1)
		 ORDER BY r.signed_at DESC LIMIT 1`,
		[sha]
	);
	return r ? { signed: true, ...r } : { signed: false, next_sha: sha };
}

type SignedCheck = Pick<Release, 'seq' | 'next_sha' | 'digest'> & { signer: string };

/**
 * I-213: posts 'maia release' on the signed next commit, through the App. Live's ruleset requires
 * it, pinned to the App, so nothing reaches live that no person signed: not a promotion PR opened
 * by hand, not a check renamed in a workflow. Returns the commit, or null with no forge.
 */
export async function postReleaseCheck(ctx: OpContext, r: SignedCheck) {
	// I-249: through the outbox: refused now, it is sent again by the drain, never lost.
	const sent = await send(ctx, releaseCheck(r));
	return sent === 'none' ? null : r.next_sha;
}
function releaseCheck(r: SignedCheck): Write {
	return {
		kind: 'check',
		check: {
			sha: r.next_sha,
			name: RELEASE_CHECK_NAME,
			conclusion: 'success',
			title: `Signed by ${r.signer} (R-${r.seq})`,
			summary: `Passkey signature over next ${r.next_sha} and the intents it carries; digest ${r.digest}.`
		}
	};
}

/**
 * What follows a signature: each intent's trace and its move to Shipping, the 'maia release' check
 * live requires (I-213), and the pinned promotion (I-81).
 */
async function recordSigning(ctx: OpContext, r: Release) {
	for (const intent of r.intents)
		await appendTrace(ctx, {
			about: [intent],
			kind: 'decided',
			title: `Signed for live by ${ctx.user.name} (R-${r.seq})`,
			description: `Passkey signature over next ${r.next_sha.slice(0, 7)} and its ${r.intents.length} intents`,
			summary: `Release R-${r.seq}: next ${r.next_sha}, digest ${r.digest}. It goes live by itself.`
		});
	// I-78: signed, the release to live is running: its intents are Shipping until live serves them.
	const signed = await ctx.db.query<{ id: string }>(
		`SELECT id FROM intent WHERE id = ANY($1::uuid[]) AND ${STATE_IS('state', 'proposal')}`,
		[r.intents]
	);
	for (const i of signed)
		await moveIntent(ctx, i.id, 'proposal', 'shipping', `Signed by ${ctx.user.name} (R-${r.seq})`);
	// Record both effects before committing. Only the outbox drain may contact GitHub.
	const writes = await enqueue(
		(sql, params) => ctx.db.query(sql, params),
		[
			{ write: releaseCheck({ ...r, signer: ctx.user.name }) },
			{
				write: {
					kind: 'heal',
					action: { do: 'promote', to: 'live', sha: r.next_sha }
				}
			}
		]
	);
	if (config.github.requireReleaseDelivery && writes.length !== 2)
		throw new OpError(400, 'no_forge: cannot record signed release delivery');
	return writes.length;
}

export const releaseOps = [
	defineOp({
		name: 'release.status',
		kind: 'query',
		description:
			'I-11: the signed release covering a next commit (sha), or the newest signed one; public, for the deploy and the promotion.',
		input: z.object({
			sha: z
				.string()
				.regex(/^[0-9a-f]{40}$/)
				.nullable()
				.default(null)
		}),
		run: (ctx, { sha }) => releaseStatus(ctx, sha)
	}),
	defineOp({
		name: 'release.pending',
		kind: 'query',
		description:
			"The release waiting in Proposal for a passkey signature. Shows the exact snapshot, staged artifact and evidence when Live owns verification, otherwise the next commit. Lists the intents it carries, each with what the signer reviews (I-272): the goal's First principles, its gate changes with rule, the rule replaced and loosens, the risk areas its merge touched (null: unknown), quiet (tests and gates only) and numbers (fix rounds, reverts, idea to proposal in seconds); null when none.",
		input: z.object({}),
		run: async (ctx) => {
			if (await snapshotsActive(ctx)) {
				const r = await pendingSnapshot(ctx);
				return r ? { ...r.summary, intents: await reviewed(ctx, r.intents) } : null;
			}
			const [r] = await ctx.db.query<{ intents: Shown[] }>(
				`SELECT ${STATUS_COLUMNS} FROM release r WHERE r.state = 'pending' ORDER BY r.seq DESC LIMIT 1`
			);
			return r ? { ...r, intents: await reviewed(ctx, r.intents) } : null;
		}
	}),
	defineOp({
		name: 'release.recheck',
		kind: 'mutation',
		description:
			"Posts the 'maia release' check again on the newest signed release's next commit (I-213), when the one posted at signing was lost; live's ruleset requires it.",
		input: z.object({}),
		run: async (ctx) => {
			const r = await one(
				ctx.db.query<{
					seq: string;
					next_sha: string;
					digest: string;
					signer_name: string;
				}>(
					`SELECT seq, next_sha, digest, signer_name FROM release WHERE state = 'signed'
				 ORDER BY signed_at DESC LIMIT 1`
				),
				'no_signed_release'
			);
			const sha = await postReleaseCheck(ctx, { ...r, signer: r.signer_name });
			if (!sha) throw new OpError(400, 'no_forge: only live posts checks');
			return { next_sha: sha, release: `R-${r.seq}` };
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
				if ('snapshot' in r && digest !== r.digest) throw new OpError(400, 'stale_review');
				const nonce = randomBytes(16).toString('hex');
				const challenge = challengeOf(r.digest, nonce);
				const options = await passkeyOptions(ctx, challenge);
				const RELEASE_TABLE = 'snapshot' in r ? 'delivery.release' : 'release';
				await ctx.db.query(
					`UPDATE ${RELEASE_TABLE} SET nonce = $2, challenge = $3, challenge_user = $4,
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
		run: async (ctx, { release, response }) => {
			const done = await transaction(ctx, async (t) => {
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
				if ('snapshot' in r) return signSnapshot(t, r, key.credentialID, response);
				const [row] = await t.db.query<{ signed_at: string }>(
					`UPDATE release SET state = 'signed', challenge = NULL, signed_by = $2, signer_name = $3,
					   credential_id = $4, assertion = $5, signed_at = now()
					 WHERE id = $1 AND state = 'pending' AND challenge = $6 AND challenge_expires>clock_timestamp() RETURNING signed_at`,
					[
						r.id,
						ctx.user.id,
						ctx.user.name,
						key.credentialID,
						JSON.stringify(response),
						r.challenge
					]
				);
				if (!row) throw new OpError(400, 'already_signed');
				return { ...row, r, queued: await recordSigning(t, r) };
			});
			if ('snapshot' in done) return done;
			const { r } = done;
			if (done.queued && !inTransaction(ctx))
				await drain(ctx).catch((error: unknown) =>
					log('warn', 'release.drain_deferred', { release: r.id, error })
				);
			return {
				release: r.id,
				next_sha: r.next_sha,
				signed_by: ctx.user.name,
				signed_at: done.signed_at
			};
		}
	})
];
