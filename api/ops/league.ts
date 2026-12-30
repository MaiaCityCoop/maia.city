// The Solarpunk League: anybody with a finished sign-up (a passkey and a verified email) nominates
// a startup; the admins read what came in.
import * as z from 'zod';
import { offsetOf, paged, PAGING } from './page';
import { defineOp, OpError } from './registry';

/** What a startup is good for; the words for each are in src/lib/league/league.ts. */
export const GOOD_FOR = [
	...['energy', 'food', 'water', 'homes', 'nature', 'health'],
	...['learning', 'making', 'moving', 'work', 'community', 'climate']
];
/** As many as one person may send in a day. */
export const A_DAY = 10;

const words = (most: number) => z.string().trim().min(1).max(most);

type Nomination = {
	id: string;
	startup: string;
	country: string;
	line: string;
	categories: string[];
	founders: string | null;
	site: string | null;
	created_at: string;
	by: string | null;
	email: string | null;
};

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
			site: z
				.url({ protocol: /^https?$/ })
				.max(300)
				.optional()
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
			'Every startup nominated for the Solarpunk League, newest first, with all answers, who sent it and when.' +
			PAGING(200),
		input: z.object(paged(200, 500)),
		run: async (ctx, i) => ({
			nominations: await ctx.db.query<Nomination>(
				`SELECT n.id, n.startup, n.country, n.line, n.categories, n.founders, n.site, n.created_at,
				        m.name AS by, m.email
				 FROM nomination n LEFT JOIN member m ON m.user_id = n.user_id
				 ORDER BY n.created_at DESC, n.id DESC LIMIT $1 OFFSET $2`,
				[i.limit, offsetOf(i.cursor)]
			)
		})
	})
];
