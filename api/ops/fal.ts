// Any model of fal, through our own MCP: priced before it runs, never past the limit, and what
// comes out kept in our storage by its hash.
import * as z from 'zod';
import { config } from '../config';
import { getFal, Refused, type Asked, type Fal } from '../fal';
import { type File, keep, links } from './fal-files';
import { recall } from './fal-recall';
import { fromRun } from './recipes';
import { defineOp, one, OpError, type OpContext } from './registry';
import { tx } from './tx';

const { limitUsd, days, inputLinkSeconds } = config.fal;
const model = z
	.string()
	.regex(/^[a-z0-9][\w.-]*(\/[a-z0-9][\w.-]*)+$/i)
	.max(200);
const input = z.record(z.string(), z.unknown());
const bad = (why: string) => new OpError(400, `bad_input: ${why}`);
const round = (usd: number) => Math.round(usd * 1e6) / 1e6;

type Run = { id: string; model: string; usd: number | null; state: string } & Pick<
	Asked,
	'status_url' | 'response_url'
> & {
		files: File[];
		output: unknown;
	};

function fal(): Fal {
	const now = getFal();
	if (!now) throw bad('fal has no key in this environment');
	return now;
}
/** What fal itself refuses, in its own words. */
const told = (e: unknown) => (e instanceof Refused ? bad(e.message) : e);

const SPENT = `SELECT coalesce(sum(usd), 0)::float8 AS spent FROM fal_run
	WHERE state <> 'refused' AND NOT recalled AND created_at > now() - make_interval(days => $1)`;

/** Writes a run down, if the limit still holds it. One at a time, so two cannot share the rest. */
const book = (ctx: OpContext, name: string, given: object, usd: number) =>
	tx(ctx, async (q) => {
		await q('LOCK TABLE fal_run IN SHARE ROW EXCLUSIVE MODE');
		const [{ spent }] = await q<{ spent: number }>(SPENT, [days]);
		if (spent + usd > limitUsd + 1e-9)
			throw bad(
				`$${usd} more would pass the limit of $${limitUsd} in ${days} days ($${round(spent)} is spent)`
			);
		const [{ id }] = await q<{ id: string }>(
			`INSERT INTO fal_run (model, input, usd, state, created_by)
			 VALUES ($1, $2, $3, 'asked', $4) RETURNING id`,
			[name, JSON.stringify(given), usd, ctx.user.id]
		);
		return id;
	});

/** Every `blob:<hash>` in an input, as a link to it that ends by itself. */
async function linked(ctx: OpContext, value: unknown): Promise<unknown> {
	if (typeof value === 'string') {
		const hash = /^blob:([0-9a-f]{64})$/.exec(value)?.[1];
		if (!hash) return value;
		const [known] = await ctx.db.query('SELECT 1 FROM blob WHERE hash = $1', [hash]);
		if (!known) throw bad(`no blob ${hash}`);
		return ctx.files.downloadUrl(`blobs/${hash}`, inputLinkSeconds);
	}
	if (Array.isArray(value)) return Promise.all(value.map((v) => linked(ctx, v)));
	if (!value || typeof value !== 'object') return value;
	const all = Object.entries(value).map(async ([k, v]) => [k, await linked(ctx, v)] as const);
	return Object.fromEntries(await Promise.all(all));
}

const shown = ({ id, model, usd, state, files, output }: Run) => ({
	...{ id, model, usd: usd === null ? null : Number(usd), state, files, output }
});

export const falOps = [
	defineOp({
		name: 'fal.models',
		kind: 'query',
		outside: true,
		description:
			"Finds models of fal by what they do (`query`, `category` such as text-to-speech, text-to-audio, video-to-audio, text-to-image, image-to-video), or with `model` gives one model's whole input schema.",
		input: z.object({
			query: z.string().max(200).optional(),
			category: z.string().max(60).optional(),
			model: model.optional(),
			limit: z.number().int().min(1).max(50).default(20)
		}),
		run: async (_, { query, category, model: one, limit }) => {
			const search = {
				limit: String(limit),
				...(query && { q: query }),
				...(category && { category })
			};
			const asked = one ? { endpoint_id: one, expand: 'openapi-3.0' } : search;
			const all = await fal()
				.models(asked)
				.catch((e) => Promise.reject(told(e)));
			return all.map(({ endpoint_id, metadata, openapi }) => ({
				...{ model: endpoint_id, about: metadata },
				...(openapi ? { openapi } : {})
			}));
		}
	}),
	defineOp({
		name: 'fal.quote',
		kind: 'query',
		description:
			'What one exact request to a model of fal would cost in USD, without running it: `usd` (null if fal cannot tell beforehand) and what is spent of the limit. Ask before every fal.make, and tell the person the price.',
		input: z.object({ model, input }),
		run: async (ctx, { model: name, input: given }) => {
			const price = await fal()
				.price(name, given)
				.catch((e) => Promise.reject(told(e)));
			const { spent } = await one(ctx.db.query<{ spent: number }>(SPENT, [days]));
			return { ...price, spent: round(spent), limit: limitUsd, days };
		}
	}),
	defineOp({
		name: 'fal.make',
		kind: 'mutation',
		description:
			'Runs any model of fal: voice, music, effects, pictures, video, 3D. It costs real money: run it only for a price the person agreed to, given as `max_usd`. It is refused if it costs more, or passes the limit for all runs together. What fal cannot price runs only with `unpriced: true`, and then counts with all of `max_usd`, though its bill may differ. Something in our storage goes into `input` as `blob:<hash>`. Answers an id for fal.result.',
		input: z.object({
			model,
			input,
			max_usd: z.number().positive().max(limitUsd),
			unpriced: z.boolean().default(false)
		}),
		run: async (ctx, { model: name, input: given, max_usd: most, unpriced }) => {
			const now = fal();
			const sent = (await linked(ctx, given)) as object;
			const price = await now.price(name, sent).catch((e) => Promise.reject(told(e)));
			if (price.usd === null && !unpriced)
				throw bad(
					'fal cannot say what this costs; with unpriced: true it counts with all of max_usd'
				);
			const usd = price.usd ?? most;
			if (usd > most) throw bad(`it costs $${usd}, more than the $${most} agreed`);
			const id = await book(ctx, name, given, usd);
			// Any other failure leaves the run as asked: nobody knows whether it ran, so it counts.
			const asked = await now
				.submit(name, sent)
				.catch((e) => (e instanceof Refused ? e : Promise.reject(e)));
			const urls = asked instanceof Refused ? [] : [asked.status_url, asked.response_url];
			const request = asked instanceof Refused ? null : asked.request_id;
			await ctx.db.query(
				'UPDATE fal_run SET state = $2, status_url = $3, response_url = $4, request = $5 WHERE id = $1',
				[id, urls.length ? 'running' : 'refused', urls[0] ?? null, urls[1] ?? null, request]
			);
			if (asked instanceof Refused) throw told(asked);
			return { id, usd, confidence: price.confidence };
		}
	}),
	defineOp({
		name: 'fal.result',
		kind: 'mutation',
		outside: true,
		description:
			"How a run of fal.make goes: `running`, `done` or `failed`. When it is done its files are kept in our storage: `files[].hash` (a sound's goes into a film's `sounds`; blob.url gives a link). A file over 50 MB stays a link of fal's.",
		input: z.object({ id: z.uuid() }),
		run: async (ctx, { id }) => {
			const run = await one(
				ctx.db.query<Run>(
					`SELECT id, model, usd, state, files, output, status_url, response_url
				 FROM fal_run WHERE id = $1`,
					[id]
				)
			);
			if (run.state !== 'running') return shown(run);
			const got = await fal().result(run);
			if (!got) return shown(run);
			const files: File[] = [];
			if (got.ok) for (const link of links(got.output)) files.push(await keep(ctx, link));
			const done = { ...run, state: got.ok ? 'done' : 'failed', files, output: got.output };
			await ctx.db.query('UPDATE fal_run SET state = $2, files = $3, output = $4 WHERE id = $1', [
				...[id, done.state, JSON.stringify(files), JSON.stringify(got.output)]
			]);
			await fromRun(ctx, id, files);
			return shown(done);
		}
	}),
	defineOp({
		name: 'fal.ingest',
		capability: 'fal.result',
		kind: 'mutation',
		outside: true,
		description:
			"Writes down what fal itself remembers (90 days) and did not come through fal.make: the whole input with its prompt and instructions, and the files that went in and came out, kept as ours. It runs nothing and costs nothing. One page at a time, newest first: go on with `next` as `cursor`; the same page again only adds what is missing. With `request`, just that one. Runs still going are left out. `usd` is fal's price for such a request now, null if it cannot tell.",
		input: z.object({
			models: z.array(model).min(1).max(50),
			request: z.string().max(80).optional(),
			since: z.iso.datetime().optional(),
			until: z.iso.datetime().optional(),
			cursor: z.string().max(500).optional(),
			limit: z.number().int().min(1).max(50).default(10)
		}),
		run: (ctx, asked) => recall(ctx, fal(), asked).catch((e) => Promise.reject(told(e)))
	}),
	defineOp({
		name: 'fal.runs',
		kind: 'query',
		outside: true,
		description:
			'What was asked of fal lately, newest first: model, input, price, how it went, the files that went in (`given`) and came out. `recalled`: read back by fal.ingest.',
		input: z.object({ limit: z.number().int().min(1).max(100).default(20) }),
		run: (ctx, { limit }) =>
			ctx.db.query(
				`SELECT id, model, input, usd::float8 AS usd, state, files, given, request, recalled, created_by, created_at::text AS at
				 FROM fal_run ORDER BY created_at DESC LIMIT $1`,
				[limit]
			)
	})
];
