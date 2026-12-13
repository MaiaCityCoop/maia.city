// I-128 Content 3, I-264: an approved post goes out through Zernio, and its state comes back. The
// post's life at Zernio (approved -> scheduled -> publishing -> posted | failed, and cancelling;
// content-contract.md, I-126) is its post actor's (api/ops/post-actor.ts): these ops check what a
// person may ask and send the actor a message. Only a post a person approved is sent, with exactly
// the approved content, keyed by its id (Zernio's Idempotency-Key and externalId), so a retry never
// posts twice. Zernio's verified webhooks are events for the actor, and its own tick reads back what
// they missed. Which Zernio is used is api/zernio.ts's call: the fake everywhere but live.
import * as z from 'zod';
import { config } from '../config';
import { publicationOf, ZERNIO_PLATFORM, type ZernioPost } from '../zernio';
import { read, run as runActors, send, sendMany } from './actors';
import { POSTS } from './content';
import './post-actor';
import { defineOp, OpError, type OpContext, one } from './registry';

type PostRow = {
	id: string;
	platform: string;
	content: { text?: string; parts?: string[] };
	scheduled_at: string | null;
	state: string;
	approved_at: string | null;
};

async function postOf(ctx: OpContext, id: string): Promise<PostRow> {
	const p = await one(
		ctx.db.query<PostRow>(
			`SELECT id, platform, content, scheduled_at, state, approved_at FROM ${POSTS} WHERE id = $1`,
			[id]
		)
	);
	return p;
}

/** The text that goes out: the post's own text, or a thread's parts (X text first). */
function textOf(p: PostRow): string {
	const text = p.content.text ?? p.content.parts?.join('\n\n') ?? '';
	if (!text.trim()) throw new OpError(400, 'bad_content: nothing to publish');
	return text;
}

/** The connected Zernio account for our platform: connecting one in Zernio is all it takes. */
async function accountFor(ctx: OpContext, platform: string) {
	const zernio = ZERNIO_PLATFORM[platform];
	if (!zernio) throw new OpError(400, `not_supported: ${platform}`);
	const found = (await ctx.ports.publisher.accounts()).find(
		(a) => a.platform === zernio && a.active
	);
	if (!found) throw new OpError(400, `not_connected: ${platform}`);
	return { zernio, accountId: found.id };
}

/**
 * Lets the post's actor take a message now rather than at the next pass: its step, the outbox's
 * send, and the step on Zernio's answer. What is not done here, the pass every minute does.
 */
async function settle(ctx: OpContext, post: string) {
	const only = { kind: 'post', key: post };
	await runActors(ctx, { budgetMs: 10_000, only });
	await runActors(ctx, { budgetMs: 10_000, only });
	const p = await postOf(ctx, post);
	const a = await read(ctx, 'post', post);
	return { state: p.state, url: (a.data as { url?: string | null }).url ?? null };
}

/** A Zernio event for one of our posts, found by Zernio's id; the route applies each event once (I-308). */
export async function applyEvent(
	ctx: OpContext,
	event: { id: string; event: string; post: ZernioPost }
) {
	const publication = publicationOf(event.post);
	const [actor] = await ctx.db.query<{ key: string }>(
		`SELECT key FROM actor WHERE kind = 'post' AND data->>'external_id' = $1`,
		[publication.externalId]
	);
	if (!actor) return { applied: false, duplicate: false };
	await send(ctx, { kind: 'post', key: actor.key, type: 'event', payload: { publication } });
	return { applied: true, ...(await settle(ctx, actor.key)) };
}

const post = z.uuid();
const at = z.iso.datetime({ offset: true });

export const contentPublishOps = [
	defineOp({
		name: 'stories.publish',
		kind: 'mutation',
		description:
			"Send an approved post to Zernio, which publishes it at its scheduled_at (or now when it has none). Only a post in state approved, with exactly the approved content; keyed by the post's id, so sending it twice never posts twice. Returns { state, url }: publishing while Zernio has not answered yet. Everywhere but live this goes to a fake that cannot publish.",
		input: z.object({ post }),
		run: async (ctx, i) => {
			const p = await postOf(ctx, i.post);
			if (p.state !== 'approved' || !p.approved_at)
				throw new OpError(400, `wrong_state: ${p.state}`);
			const { zernio, accountId } = await accountFor(ctx, p.platform);
			await send(ctx, {
				kind: 'post',
				key: p.id,
				type: 'publish',
				payload: {
					key: p.id,
					text: textOf(p),
					platform: zernio,
					accountId,
					scheduledFor: p.scheduled_at ? new Date(p.scheduled_at).toISOString() : null,
					timezone: config.zernio.timezone
				}
			});
			return settle(ctx, p.id);
		}
	}),
	defineOp({
		name: 'stories.reschedule',
		kind: 'mutation',
		description:
			'Move a scheduled post to another time at Zernio and here. Only a post in state scheduled.',
		input: z.object({ post, scheduled_at: at }),
		run: async (ctx, i) => {
			const p = await postOf(ctx, i.post);
			if (p.state !== 'scheduled') throw new OpError(400, `wrong_state: ${p.state}`);
			const when = new Date(i.scheduled_at).toISOString();
			await ctx.db.query(`UPDATE content_post SET scheduled_at = $2 WHERE id = $1`, [p.id, when]);
			await send(ctx, {
				kind: 'post',
				key: p.id,
				type: 'reschedule',
				payload: { scheduledFor: when, timezone: config.zernio.timezone }
			});
			return settle(ctx, p.id);
		}
	}),
	defineOp({
		name: 'stories.cancel',
		kind: 'mutation',
		description:
			'Take a scheduled post back from Zernio before it goes out: it is approved again here and can be published, edited (back to draft) or dropped.',
		input: z.object({ post }),
		run: async (ctx, i) => {
			const p = await postOf(ctx, i.post);
			if (p.state !== 'scheduled') throw new OpError(400, `wrong_state: ${p.state}`);
			await send(ctx, { kind: 'post', key: p.id, type: 'cancel' });
			return settle(ctx, p.id);
		}
	}),
	defineOp({
		name: 'stories.reconcile',
		kind: 'mutation',
		description:
			"Read every scheduled or publishing post back from Zernio now (each post's own tick does this every 10 minutes, in case a webhook was missed). Returns { checked }.",
		input: z.object({}),
		run: async (ctx) => {
			const open = await ctx.db.query<{ key: string }>(
				`SELECT key FROM actor WHERE kind = 'post' AND state IN ('scheduled', 'publishing')
				 ORDER BY updated_at LIMIT 50`
			);
			await sendMany(
				ctx,
				open.map((a) => ({ kind: 'post', key: a.key, type: 'poll' }))
			);
			await runActors(ctx, { budgetMs: 20_000 });
			await runActors(ctx, { budgetMs: 20_000 });
			return { checked: open.length };
		}
	})
];

/**
 * I-264: a posted post's live URL as an artifact the post points at, once: the artifact is made
 * only while the post points at none. The outbox's stories adapter sends it (I-325).
 */
export async function linkPost(
	ctx: OpContext,
	w: { post: string; platform: string; url: string }
): Promise<void> {
	await ctx.db.query(
		`WITH a AS (
		   INSERT INTO artifact (id, kind, title, url, created_by)
		   SELECT gen_random_uuid(), 'other', $2, $3, 'zernio' FROM content_post
		   WHERE id = $1 AND artifact_id IS NULL RETURNING id)
		 UPDATE content_post p SET artifact_id = a.id, updated_at = now() FROM a WHERE p.id = $1`,
		[w.post, `${w.platform} post`, w.url]
	);
}
