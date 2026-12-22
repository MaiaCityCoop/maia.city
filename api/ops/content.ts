// I-126 Content 1: stories and their posts. Agents draft over MCP; a person approves each post.
// The model (types, limits, columns) is api/shared/content.ts, shared with the view.
import * as z from 'zod';
import {
	columnOf,
	DESTINATIONS,
	problems,
	TYPES,
	type PostContent,
	type PostState,
	type PostType
} from '../shared';
import { author } from './author';
import { defineOp, OpError, type OpContext, one } from './registry';

type Post = {
	id: string;
	story_id: string;
	platform: string;
	type: PostType;
	content: PostContent;
	state: PostState;
};
type Story = { id: string; title: string; body: string; updated_at: string };

const POST = `id, story_id, platform, type, content, state, scheduled_at, approved_by, approved_at,
	url, error, updated_at`;
/**
 * I-264: posts as everyone reads them. content_post keeps the person's part (draft, review,
 * approved, dropped); from approval on, the post actor's state is the post's (once the actor moved
 * after that approval), with Zernio's id, the URL and the error from its data.
 */
export const POSTS = `(SELECT p.id, p.seq, p.story_id, p.platform, p.type, p.content, p.scheduled_at,
	  p.approved_by, p.approved_at, p.updated_at, p.artifact_id,
	  CASE WHEN p.state <> 'approved' OR a.updated_at < p.approved_at OR a.state IS NULL THEN p.state
	       WHEN (a.data->>'sending')::boolean THEN 'publishing' ELSE a.state END AS state,
	  a.data->>'external_id' AS external_id, a.data->>'url' AS url, a.data->>'error' AS error
	FROM content_post p LEFT JOIN actor a ON a.kind = 'post' AND a.key = p.id::text) post`;
/** A post handed to the publisher, or out, is no longer ours to change. */
const OPEN: PostState[] = ['draft', 'review', 'approved', 'failed'];

const id = z.uuid();
const title = z.string().trim().min(1).max(200);
const body = z.string().max(20_000);
const scheduled = z.iso.datetime({ offset: true });
const content = z.strictObject({
	text: z.string().max(100_000).optional(),
	title: z.string().max(500).optional(),
	parts: z.array(z.string().max(100_000)).max(100).optional(),
	media: z
		.array(
			z.strictObject({
				kind: z.enum(['image', 'video']),
				url: z.url({ protocol: /^https$/ }).optional(),
				blob: z
					.string()
					.regex(/^[0-9a-f]{64}$/)
					.optional(),
				alt: z.string().max(1000).optional()
			})
		)
		.max(20)
		.optional(),
	poll: z
		.strictObject({
			options: z.array(z.string().trim().min(1).max(25)).max(10),
			minutes: z.number().int().min(5).max(10_080)
		})
		.optional()
});

async function cards(ctx: OpContext, story: string | null) {
	const stories = await ctx.db.query<Story>(
		`SELECT id, title, body, updated_at FROM content_story
		 WHERE $1::uuid IS NULL OR id = $1 ORDER BY seq DESC`,
		[story]
	);
	const posts = await ctx.db.query<Post>(
		`SELECT ${POST} FROM ${POSTS} WHERE $1::uuid IS NULL OR story_id = $1 ORDER BY seq`,
		[story]
	);
	return stories.map((s) => {
		const own = posts.filter((p) => p.story_id === s.id);
		return { ...s, ...columnOf(own.map((p) => p.state)), posts: own };
	});
}

async function postOf(ctx: OpContext, post: string, states: PostState[]) {
	const p = await one(ctx.db.query<Post>(`SELECT ${POST} FROM ${POSTS} WHERE id = $1`, [post]));
	if (!states.includes(p.state)) throw new OpError(400, `wrong_state: ${p.state}`);
	return p;
}

function check(platform: string, type: PostType, c: PostContent) {
	const found = problems(platform, type, c);
	if (found.length) throw new OpError(400, `bad_content: ${found.join('; ')}`);
}

export const contentOps = [
	defineOp({
		name: 'stories.destinations',
		kind: 'query',
		description: 'What can be posted where: the post types and each destination limits.',
		input: z.object({}),
		run: async () => ({ types: TYPES, destinations: DESTINATIONS })
	}),
	defineOp({
		name: 'stories.stories',
		kind: 'query',
		description:
			'Every story with its posts, newest first. column is where its least advanced post is (story, derive, approval, scheduled, publishing, posted); progress counts the posts past it.',
		input: z.object({}),
		run: async (ctx) => ({ stories: await cards(ctx, null) })
	}),
	defineOp({
		name: 'stories.story',
		kind: 'query',
		description: 'One story with its posts.',
		input: z.object({ story: id }),
		run: async (ctx, i) => {
			const card = await one(cards(ctx, i.story));
			return card;
		}
	}),
	defineOp({
		name: 'stories.create_story',
		kind: 'mutation',
		description: 'A new story: one origin (body says what happened) that posts are derived from.',
		input: z.object({ title, body: body.default('') }),
		run: async (ctx, i) => {
			const who = author(ctx);
			const [s] = await ctx.db.query<{ id: string }>(
				`INSERT INTO content_story (title, body, agent, person) VALUES ($1, $2, $3, $4)
				 RETURNING id`,
				[i.title, i.body, who.agent, who.person]
			);
			return { id: s.id };
		}
	}),
	defineOp({
		name: 'stories.update_story',
		kind: 'mutation',
		description: "Change a story's title or body. Its posts stay as they are.",
		input: z.object({ story: id, title: title.optional(), body: body.optional() }),
		run: async (ctx, i) => {
			const s = await one(
				ctx.db.query<{ id: string }>(
					`UPDATE content_story SET title = coalesce($2, title), body = coalesce($3, body),
				 updated_at = now() WHERE id = $1 RETURNING id`,
					[i.story, i.title ?? null, i.body ?? null]
				)
			);
			return { id: s.id };
		}
	}),
	defineOp({
		name: 'stories.draft',
		kind: 'mutation',
		description:
			'Derive a post from a story, written for its platform and type (see stories.destinations; limits are checked now). It starts as a draft; stories.submit asks a person to approve it.',
		input: z.object({
			story: id,
			platform: z.string().min(1).max(40),
			type: z.enum(TYPES),
			content,
			scheduled_at: scheduled.optional()
		}),
		run: async (ctx, i) => {
			check(i.platform, i.type, i.content);
			const s = await one(ctx.db.query('SELECT id FROM content_story WHERE id = $1', [i.story]));
			const who = author(ctx);
			const [p] = await ctx.db.query<{ id: string }>(
				`INSERT INTO content_post (story_id, platform, type, content, scheduled_at, agent, person)
				 VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
				[
					i.story,
					i.platform,
					i.type,
					JSON.stringify(i.content),
					i.scheduled_at ?? null,
					who.agent,
					who.person
				]
			);
			return { id: p.id };
		}
	}),
	defineOp({
		name: 'stories.edit',
		kind: 'mutation',
		description:
			"Change a post's content or time (scheduled_at null clears it). Any edit puts it back to draft: an approval is of exactly what was approved.",
		input: z.object({
			post: id,
			content: content.optional(),
			scheduled_at: scheduled.nullable().optional()
		}),
		run: async (ctx, i) => {
			const p = await postOf(ctx, i.post, OPEN);
			const next = i.content ?? p.content;
			check(p.platform, p.type, next);
			await ctx.db.query(
				`UPDATE content_post SET content = $2, state = 'draft', approved_by = NULL,
				 approved_at = NULL,
				 scheduled_at = CASE WHEN $3 THEN $4::timestamptz ELSE scheduled_at END,
				 updated_at = now() WHERE id = $1`,
				[i.post, JSON.stringify(next), i.scheduled_at !== undefined, i.scheduled_at ?? null]
			);
			return { id: i.post };
		}
	}),
	defineOp({
		name: 'stories.submit',
		kind: 'mutation',
		description: 'Ask a person to approve a draft.',
		input: z.object({ post: id }),
		run: async (ctx, i) => {
			await postOf(ctx, i.post, ['draft']);
			await ctx.db.query(
				`UPDATE content_post SET state = 'review', updated_at = now() WHERE id = $1`,
				[i.post]
			);
			return { id: i.post };
		}
	}),
	defineOp({
		name: 'stories.approve',
		kind: 'mutation',
		description:
			'A person approves one post in review (post), or every one of a story (story). Only a person: agents are refused.',
		input: z
			.object({ post: id.optional(), story: id.optional() })
			.refine((i) => !i.post !== !i.story, 'give a post or a story'),
		run: async (ctx, i) => {
			if (i.post) await postOf(ctx, i.post, ['review']);
			const rows = await ctx.db.query(
				`UPDATE content_post SET state = 'approved', approved_by = $3, approved_at = now(),
				 updated_at = now() WHERE state = 'review' AND (id = $1 OR story_id = $2) RETURNING id`,
				[i.post ?? null, i.story ?? null, ctx.user.name]
			);
			return { approved: rows.length };
		}
	}),
	defineOp({
		name: 'stories.drop',
		kind: 'mutation',
		description: 'Drop a post: it no longer counts for its story. Nothing is deleted.',
		input: z.object({ post: id }),
		run: async (ctx, i) => {
			await postOf(ctx, i.post, OPEN);
			await ctx.db.query(
				`UPDATE content_post SET state = 'dropped', updated_at = now() WHERE id = $1`,
				[i.post]
			);
			return { id: i.post };
		}
	})
];
