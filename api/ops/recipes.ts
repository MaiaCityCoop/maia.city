// How each sound, picture and video was made: the run of fal it came from, with its whole input,
// or in words for what was cut, mixed or made elsewhere, with the files it was made from. It hangs
// on the file's hash, so every film that uses the file has it.
import * as z from 'zod';
import * as v from '../engine';
import type { File } from './fal-files';
import { readDoc, versionAt } from './engine-store';
import { defineOp, OpError, type OpContext } from './registry';
import type { Q } from './tx';

const HASH = /^[0-9a-f]{64}$/;
const hash = z.string().regex(HASH, 'a BLAKE3 hash');
const how = z.string().trim().min(1).max(20_000);
const sources = z.array(hash).max(50);
export const SAID = {
	how: how
		.optional()
		.describe('How it was made, exactly enough to do it again: the tool, its settings, the cuts'),
	from: sources.default([]).describe('The hashes of the files it was made from')
};

type Origin = { run: string | null; how: string | null; from: string[] };
type Told = { how?: string; from: string[] };

async function areBlobs(ctx: OpContext, hashes: string[]) {
	const there = await ctx.db.query<{ hash: string }>('SELECT hash FROM blob WHERE hash = ANY($1)', [
		hashes
	]);
	const lost = hashes.find((h) => !there.some((b) => b.hash === h));
	if (lost) throw new OpError(400, `bad_input: no blob ${lost}`);
}

/** Where a file at one of fal's links comes from: what was said, or else the run that made it. */
export async function origin(ctx: OpContext, { url, how, from }: { url: string } & Told) {
	if (how) {
		await areBlobs(ctx, from);
		return { run: null, how, from };
	}
	const [made] = await ctx.db.query<{ id: string }>(
		'SELECT id FROM fal_run WHERE strpos(output::text, $1) > 0 LIMIT 1',
		[JSON.stringify(url)]
	);
	if (made) return { run: made.id, how: null, from: [] };
	throw new OpError(
		400,
		'bad_input: say how it was made: no run we know made that link. If fal made it just so, fal.ingest its request first; if it was cut or mixed, give how and from'
	);
}

/** Writes recipes down. A run says more than words, so words never take its place. */
export const told = (ctx: OpContext, recipes: (Origin & { hash: string })[]) =>
	ctx.db.query(
		`INSERT INTO recipe (hash, run, how, sources, created_by)
		 SELECT DISTINCT ON (r.hash) r.hash, r.run, r.how,
		   ARRAY(SELECT jsonb_array_elements_text(r."from")), $2
		 FROM jsonb_to_recordset($1) r(hash text, run uuid, how text, "from" jsonb)
		 ON CONFLICT (hash) DO UPDATE SET run = excluded.run, how = excluded.how,
		   sources = excluded.sources, created_by = $2, created_at = now()
		 WHERE recipe.run IS NULL`,
		[JSON.stringify(recipes), ctx.user.id]
	);

export const fromRun = (ctx: OpContext, run: string, files: File[]) =>
	told(
		ctx,
		files.flatMap(({ hash }) => (hash ? [{ hash, run, how: null, from: [] }] : []))
	);

/** Every file a film names, by hash, with the places that name it. */
export function mediaOf(data: unknown, path = '', found = new Map<string, string[]>()) {
	if (typeof data === 'string') {
		if (HASH.test(data)) found.set(data, [...(found.get(data) ?? []), path]);
	} else if (data && typeof data === 'object')
		for (const [k, value] of Object.entries(data)) {
			const name = Array.isArray(data) ? ((value as { id?: string } | null)?.id ?? k) : k;
			mediaOf(value, path ? `${path}.${name}` : name, found);
		}
	return found;
}

/** Refuses files that are new in a document and that nobody can say the making of. */
export async function withRecipes(q: Q, now: unknown, before?: unknown) {
	const old = mediaOf(before);
	const added = [...mediaOf(now).keys()].filter((h) => !old.has(h));
	if (!added.length) return;
	const [bare] = await q<{ hash: string }>(
		`SELECT b.hash FROM blob b LEFT JOIN recipe r ON r.hash = b.hash
		 WHERE b.hash = ANY($1) AND r.hash IS NULL LIMIT 1`,
		[added]
	);
	if (bare)
		throw new OpError(400, `bad_input: ${bare.hash} has no recipe: engine.recipe_add says how`);
}

type Recipe = {
	hash: string;
	how: string | null;
	from: string[];
	model: string | null;
	input: unknown;
};
/** The recipes of these files and of all they were made from, theirs first. */
const RECIPES = `WITH RECURSIVE part (hash) AS (
	  SELECT unnest($1::text[])
	  UNION
	  SELECT i.hash FROM part p JOIN recipe r ON r.hash = p.hash LEFT JOIN fal_run f ON f.id = r.run,
	    LATERAL (SELECT unnest(r.sources) AS hash
	      UNION SELECT g ->> 'hash' FROM jsonb_array_elements(coalesce(f.given, '[]')) g) i
	  WHERE i.hash IS NOT NULL
	)
	SELECT r.hash, b.content_type AS type, r.how, r.sources AS "from", f.model, f.input, f.given,
	  f.request, f.usd::float8 AS usd, coalesce(f.created_at, r.created_at)::text AS at
	FROM part p JOIN recipe r ON r.hash = p.hash JOIN blob b ON b.hash = r.hash
	  LEFT JOIN fal_run f ON f.id = r.run
	ORDER BY array_position($1, r.hash), r.created_at, r.hash`;

export const recipesOf = (ctx: OpContext, hashes: string[]) =>
	ctx.db.query<Recipe>(RECIPES, [hashes]);

export const recipeOps = [
	defineOp({
		name: 'engine.recipes',
		capability: 'engine.read',
		kind: 'query',
		description:
			'How the sounds, pictures and videos of a film (`id`, `at`) or one file (`hash`) were made, and what those were made from: model, input with every prompt and instruction, files that went in (`given`), fal\'s request, price; or `how` in words and `from`. `used` says where in the film, `missing` lists what has no recipe. To make a similar take, give the same `model` and `input` to fal.quote and fal.make, a kept file as "blob:<hash>".',
		input: z
			.object({
				id: z.string().max(63).optional(),
				at: z.string().max(80).default('main'),
				hash: hash.optional()
			})
			.refine((i) => !i.id !== !i.hash, 'an id or a hash'),
		run: async (ctx, { id, at, hash }) => {
			const doc = id && (await readDoc(ctx, id));
			const data = doc && v.contentAt(doc.graph, versionAt(doc, at)).data;
			const named = data ? mediaOf(data) : new Map([[hash!, [] as string[]]]);
			const all = await recipesOf(ctx, [...named.keys()]);
			const have = new Set(all.map((r) => r.hash));
			return {
				recipes: all.map((r) => ({ ...r, used: named.get(r.hash) ?? [] })),
				missing: [...named].flatMap(([hash, used]) => (have.has(hash) ? [] : [{ hash, used }]))
			};
		}
	}),
	defineOp({
		name: 'engine.recipe_add',
		capability: 'engine.sound',
		kind: 'mutation',
		description:
			'Says in words how kept files were made, for those that no run of fal made just so: cut, mixed, drawn or recorded elsewhere. `from` names the files they were made from by hash, so the prompts behind them stay in reach. Said again, the new words count; the recipe of a run stays.',
		input: z.object({
			items: z
				.array(z.object({ hash, how, from: sources.default([]) }))
				.min(1)
				.max(100)
		}),
		run: async (ctx, { items }) => {
			await areBlobs(ctx, [...new Set(items.flatMap((i) => [i.hash, ...i.from]))]);
			await told(
				ctx,
				items.map((i) => ({ ...i, run: null }))
			);
			return { added: items.length };
		}
	})
];
