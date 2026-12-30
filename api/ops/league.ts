// The Solarpunk League: anybody with a finished sign-up (a passkey and a verified email) nominates
// a startup; the admins read what came in and keep the list, with ideas of their own.
import * as z from 'zod';
import { offsetOf, paged, PAGING } from './page';
import { defineOp, one, OpError, type OpContext } from './registry';

/** What a startup is good for; the words for each are in src/lib/league/league.ts. */
export const GOOD_FOR = [
	...['energy', 'food', 'water', 'homes', 'nature', 'health'],
	...['learning', 'making', 'moving', 'work', 'community', 'climate']
];
/** As many as one person may send in a day. */
export const A_DAY = 10;

/** From a submission to a posted film; the words for each are in src/lib/league/backlog.ts. */
export const LIST_STAGES = ['submitted', 'reviewed', 'draft', 'posted'] as const;

/** Who somebody on the list is for us; the words for each are in src/lib/league/backlog.ts. */
export const LIST_KINDS = ['founder', 'investor', 'network', 'voice'] as const;

const words = (most: number) => z.string().trim().min(1).max(most);

const site = z.url({ protocol: /^https?$/ }).max(300);
/** What the list may say about somebody; all of it can wait. */
const entry = {
	startup: words(80),
	founders: words(120),
	country: words(60),
	line: words(200),
	site,
	note: words(4000),
	/** Markdown: the project and its founders at length, each fact with a link to its source. */
	summary: words(20_000)
};
const goodFor = z.array(z.enum(GOOD_FOR)).max(3);
const stage = z.enum(LIST_STAGES);
const kind = z.enum(LIST_KINDS);
/** What it is about, in words of our own: co-ops, solarpunk, open hardware. */
const topics = z.array(words(60)).max(12);
const FIELDS = [
	...(['startup', 'founders', 'country', 'line', 'site', 'note', 'summary'] as const),
	...(['categories', 'stage', 'kind', 'topics'] as const)
];

type Nomination = {
	id: string;
	startup: string | null;
	country: string | null;
	line: string | null;
	categories: string[];
	founders: string | null;
	site: string | null;
	stage: string;
	kind: string;
	topics: string[];
	/** Whether there is a summary. */
	told: boolean;
	note: string | null;
	summary: string | null;
	created_at: string;
	updated_at: string;
	by: string | null;
	email: string | null;
};

/** Mends what we put there ourselves and nobody has changed since; answers whether it did. */
export async function mend({ db, user }: OpContext, id: string, i: z.output<typeof listed>) {
	const [row] = await db.query(
		`UPDATE nomination SET startup = $3, founders = $4, country = $5, line = $6, site = $7,
		   note = $8, summary = $9, categories = $10, stage = $11, kind = $12, topics = $13
		 WHERE id = $1 AND user_id = $2 AND updated_at = created_at RETURNING id`,
		[id, user.id, ...FIELDS.map((k) => i[k] ?? null)]
	);
	return !!row;
}

/** What somebody we put on the list ourselves comes with. */
export const listed = z
	.object({
		...z.object(entry).partial().shape,
		categories: goodFor.default([]),
		stage: stage.default('submitted'),
		kind: kind.default('founder'),
		topics: topics.default([])
	})
	.refine((i) => i.startup || i.founders, 'startup or founders');

/** Puts them on the list; whoever is there under that name already stays as they are. */
export async function addTo({ db, user }: OpContext, i: z.output<typeof listed>) {
	const [there] = await db.query<{ id: string }>(
		`SELECT id FROM nomination
		 WHERE lower(startup) = lower($1) OR lower(founders) = lower($2) LIMIT 1`,
		[i.startup ?? null, i.founders ?? null]
	);
	if (there) return { id: there.id, there: true };
	const [row] = await db.query<{ id: string }>(
		`INSERT INTO nomination
		   (user_id, startup, founders, country, line, site, note, summary, categories, stage,
		    kind, topics)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
		[user.id, ...FIELDS.map((k) => i[k] ?? null)]
	);
	return { id: row.id, there: false };
}

export const leagueOps = [
	defineOp({
		name: 'league.nominate',
		kind: 'mutation',
		description:
			'Nominate a startup for the Solarpunk League: its name, country, what it makes better in one sentence and one to three categories it is good for; who builds it and its website if you know them. Refused with email_required before your email is verified, and with too_many after 10 in a day.',
		input: z.object({
			startup: words(80),
			country: words(60),
			line: words(200),
			categories: z.array(z.enum(GOOD_FOR)).min(1).max(3),
			founders: words(120).optional(),
			site: site.optional()
		}),
		run: async (ctx, i) => {
			if (!ctx.user.email) throw new OpError(400, 'email_required');
			const [row] = await ctx.db.query<{ id: string }>(
				`INSERT INTO nomination (user_id, startup, country, line, categories, founders, site)
				 SELECT $1, $2, $3, $4, $5, $6, $7
				 WHERE (SELECT count(*) FROM nomination
				        WHERE user_id = $1 AND created_at > now() - interval '1 day') < $8
				 RETURNING id`,
				[
					ctx.user.id,
					i.startup,
					i.country,
					i.line,
					[...new Set(i.categories)],
					i.founders ?? null,
					i.site ?? null,
					A_DAY
				]
			);
			if (!row) throw new OpError(400, 'too_many');
			return { id: row.id };
		}
	}),
	defineOp({
		name: 'league.nominations',
		kind: 'query',
		description:
			"The league's list, newest first: every startup people nominated and every founder we put there ourselves, with all that is known, the long summary (Markdown), the note, the stage (submitted, reviewed, draft, posted) and who it came from. `stage` shows only those, `id` only that one; `brief` leaves the summary and the note out (told says whether there is a summary), for a long list." +
			PAGING(200),
		input: z.object({
			...paged(200, 500),
			stage: stage.optional(),
			id: z.uuid().optional(),
			brief: z.boolean().default(false)
		}),
		run: async (ctx, i) => ({
			nominations: await ctx.db.query<Nomination>(
				`SELECT n.id, n.startup, n.country, n.line, n.categories, n.founders, n.site, n.stage, n.kind,
				        n.topics, n.summary IS NOT NULL AS told, CASE WHEN $4 THEN NULL ELSE n.note END AS note,
				        CASE WHEN $4 THEN NULL ELSE n.summary END AS summary, n.created_at, n.updated_at,
				        m.name AS by, m.email
				 FROM nomination n LEFT JOIN member m ON m.user_id = n.user_id
				 WHERE ($3::text IS NULL OR n.stage = $3) AND ($5::uuid IS NULL OR n.id = $5)
				 ORDER BY n.created_at DESC, n.id DESC LIMIT $1 OFFSET $2`,
				[i.limit, offsetOf(i.cursor), i.stage ?? null, i.brief, i.id ?? null]
			)
		})
	}),
	defineOp({
		name: 'league.add',
		kind: 'mutation',
		description:
			"Put a founder or startup we like on the league's list, as submitted unless `stage` says otherwise. A name (startup or founders) is enough; add country, line (what it makes better, one sentence), up to three categories, site, a summary (long, in Markdown: the project, its founders, what is proven and what is only claimed, with a link to the source of each fact) and a note (why, open questions, for us) as they become known; `kind` says whether it is a founder, or an investor, network or voice that leads to founders, `topics` what it is about in short words of our own. Refused with already_there and the id when that name is on the list: use league.edit then. Only public facts about people.",
		input: listed,
		run: async (ctx, i) => {
			const { id, there } = await addTo(ctx, i);
			if (there) throw new OpError(400, `already_there: ${id}`);
			return { id };
		}
	}),
	defineOp({
		name: 'league.edit',
		kind: 'mutation',
		description:
			"Change an entry of the league's list, whoever sent it: any of its fields, its summary, its note, its kind, its topics, or its stage (submitted, reviewed, draft: its short is being made, posted). What is not named stays; null empties a field. The startup or the founders must stay named.",
		input: z
			.object({
				id: z.uuid(),
				startup: entry.startup.nullish(),
				founders: entry.founders.nullish(),
				country: entry.country.nullish(),
				line: entry.line.nullish(),
				site: entry.site.nullish(),
				note: entry.note.nullish(),
				summary: entry.summary.nullish(),
				categories: goodFor.optional(),
				stage: stage.optional(),
				kind: kind.optional(),
				topics: topics.optional()
			})
			.refine((i) => Object.keys(i).length > 1, 'nothing to change'),
		run: async (ctx, { id, ...change }) => {
			const now = await one(
				ctx.db.query<Pick<Nomination, (typeof FIELDS)[number]>>(
					`SELECT startup, founders, country, line, site, note, summary, categories, stage,
					        kind, topics
					 FROM nomination WHERE id = $1`,
					[id]
				)
			);
			const after = { ...now, ...change };
			if (!after.startup && !after.founders) throw new OpError(400, 'nameless');
			await ctx.db.query(
				`UPDATE nomination SET startup = $2, founders = $3, country = $4, line = $5, site = $6,
				   note = $7, summary = $8, categories = $9, stage = $10, kind = $11, topics = $12,
				   updated_at = now()
				 WHERE id = $1`,
				[id, ...FIELDS.map((k) => after[k])]
			);
			return { id };
		}
	}),
	defineOp({
		name: 'league.remove',
		kind: 'mutation',
		description:
			"Take an entry off the league's list for good: a test, spam, somebody we pass on or who asks for it.",
		input: z.object({ id: z.uuid() }),
		run: async (ctx, { id }) =>
			one(ctx.db.query<{ id: string }>('DELETE FROM nomination WHERE id = $1 RETURNING id', [id]))
	})
];
