// Everything in our storage by what it is: each file has a type (from its content type), tags and a
// name from whatever uses it, so nobody has to tag by hand and no tag grows old.
import * as z from 'zod';
import { engineUses } from './blob-uses';
import { offsetOf, paged, PAGING } from './page';
import { defineOp, type OpContext } from './registry';
import { tx } from './tx';

export const BLOB_TYPES = ['image', 'video', 'audio', 'code', 'document', 'other'] as const;
/** How long a page's links work: long enough to listen to what is on it. */
const LINK_SECONDS = 3600;
const UNUSED = 'Unused';
const INVOICE = 'Invoice';

/** Each word about a file ($1: the engine's), the best name first. */
const SAID = `said AS (
	SELECT hash, name, tag, film, 1 AS rank
	FROM jsonb_to_recordset($1::jsonb) u(hash text, name text, tag text, film text)
	UNION ALL SELECT invoice_blob, '${INVOICE}', '${INVOICE}', NULL, 0
	FROM billing_order WHERE invoice_blob IS NOT NULL
	UNION ALL SELECT blob_hash, title,
	  CASE WHEN note = 'Sent to avenMAIA in the chat.' THEN 'Chat image'
	    WHEN kind = 'image' THEN 'Picture'
	    WHEN title ~* '\\.(ts|js|lean|rs|sql)\\y|\\y(source|gate)\\y' THEN 'Test code' END, NULL, 2
	FROM artifact WHERE blob_hash IS NOT NULL
	UNION ALL SELECT thumbnail_hash, title, 'Link preview', NULL, 3
	FROM artifact WHERE thumbnail_hash IS NOT NULL
	UNION ALL SELECT source_hash, title, 'Original text', NULL, 3
	FROM artifact WHERE source_hash IS NOT NULL
	UNION ALL SELECT wasm_hash, NULL, '3D program', NULL, 4
	FROM engine_build WHERE wasm_hash IS NOT NULL
	UNION ALL SELECT m.hash, left(coalesce(m.input ->> 'prompt', m.input ->> 'text',
	    substring(m.how FROM '"(?:prompt|text)": ?"([^"]+)'), m.how), 90),
	  CASE WHEN m.model ~ 'tts|speech|voice' THEN 'Voice' WHEN m.model ~ 'lyria|music' THEN 'Soundtrack'
	    WHEN m.model ~ 'sound-effects|sfx' THEN 'Sound effect' END, NULL, 5
	FROM (SELECT r.hash, r.how, f.input,
	    coalesce(f.model, substring(r.how FROM '^fal ([^:]+):')) AS model
	  FROM recipe r LEFT JOIN fal_run f ON f.id = r.run) m
	UNION ALL SELECT unnest(sources), NULL, 'Raw take', NULL, 6 FROM recipe
	UNION ALL SELECT g ->> 'hash', NULL, 'Raw take', NULL, 6
	FROM fal_run, jsonb_array_elements(given) g WHERE g ->> 'hash' IS NOT NULL
	UNION ALL SELECT g ->> 'hash', NULL, 'Raw take', NULL, 6
	FROM fal_run, jsonb_array_elements(files) g WHERE g ->> 'hash' IS NOT NULL
	UNION ALL SELECT i ->> 'hash', NULL, 'Chat image', NULL, 6
	FROM maia_message, jsonb_array_elements(images) i WHERE i ->> 'hash' IS NOT NULL
)`;
/** Every file once. A film's word on a sound stands above what its recipe sounds like. */
const FILES = `WITH ${SAID}, about AS (
	SELECT hash, (array_agg(name ORDER BY rank, name) FILTER (WHERE name IS NOT NULL))[1] AS name,
	  array_agg(DISTINCT tag) FILTER (WHERE tag IS NOT NULL AND rank = 1) AS filmed,
	  array_agg(DISTINCT tag) FILTER (WHERE tag IS NOT NULL AND rank < 6) AS told,
	  array_agg(DISTINCT tag) FILTER (WHERE tag IS NOT NULL) AS tags,
	  array_agg(DISTINCT film) FILTER (WHERE film IS NOT NULL) AS films
	FROM said GROUP BY hash
), files AS (
	SELECT b.hash, b.size::float8 AS size, b.content_type, b.created_at, a.name,
	  CASE WHEN b.content_type ~ '^(image|video|audio)/' THEN split_part(b.content_type, '/', 1)
	    WHEN b.content_type ~ 'wasm|script' OR 'Test code' = ANY(a.tags) THEN 'code'
	    WHEN b.content_type ~ '^text/|pdf|json|xml' THEN 'document' ELSE 'other' END AS type,
	  coalesce(a.filmed, a.told, a.tags, CASE WHEN a.hash IS NULL THEN ARRAY['${UNUSED}'] ELSE ARRAY['Made by us'] END)
	    AS tags,
	  coalesce(a.films, '{}') AS films
	FROM blob b LEFT JOIN about a ON a.hash = b.hash
)`;

/** The old texts that nothing uses: from before $2, and none of the last day. */
const OLD = `${FILES} SELECT hash, size FROM files WHERE '${UNUSED}' = ANY(tags)
	AND content_type IN ('text/plain', 'text/typescript')
	AND created_at < least($2::date, now() - interval '1 day')`;

const engine = async (ctx: OpContext) => JSON.stringify(await engineUses(ctx));

type Row = { hash: string; type: string; tags: string[] };
/** A link to what a list shows or plays in place; none to somebody's invoice. */
const linked = (ctx: OpContext, rows: Row[]) =>
	Promise.all(
		rows.map(async (r) => ({
			...r,
			url:
				['image', 'video', 'audio'].includes(r.type) && !r.tags.includes(INVOICE)
					? await ctx.files.downloadUrl(`blobs/${r.hash}`, LINK_SECONDS)
					: null
		}))
	);

export const blobLibraryOps = [
	defineOp({
		name: 'blob.shelves',
		capability: 'blob.library',
		kind: 'query',
		description:
			'What our storage holds: for each type (image, video, audio, code, document, other) how many files and bytes, and the same for each tag within it (tag null: the whole type). A file with two tags counts under both.',
		input: z.object({}),
		run: async (ctx) =>
			ctx.db.query(
				`${FILES} SELECT type, NULL AS tag, count(*)::int AS files, sum(size) AS size
				 FROM files GROUP BY type
				 UNION ALL SELECT type, tag, count(*)::int, sum(size)
				 FROM files, unnest(tags) tag GROUP BY type, tag ORDER BY type, files DESC, tag`,
				[await engine(ctx)]
			)
	}),
	defineOp({
		name: 'blob.library',
		kind: 'query',
		outside: true,
		description:
			'Every file in our storage, newest first: its name, type (image, video, audio, code, document, other), tags (such as Soundtrack, Voice, Sound effect, 3D program, Raw take, Unused), the films it is in, its size, and a link to a picture, video or sound for an hour. Filter by type and tag; q finds words in the name or a film, or a hash.' +
			PAGING(60),
		input: z.object({
			type: z.enum(BLOB_TYPES).optional(),
			tag: z.string().max(40).optional(),
			q: z.string().trim().max(200).optional(),
			...paged(60, 200)
		}),
		run: async (ctx, { type, tag, q, limit, cursor }) =>
			linked(
				ctx,
				await ctx.db.query<Row>(
					`${FILES} SELECT f.hash, f.name, f.type, f.tags, f.films, f.size, f.content_type,
					   f.created_at, (SELECT id FROM artifact WHERE blob_hash = f.hash LIMIT 1) AS artifact
					 FROM files f WHERE ($2::text IS NULL OR f.type = $2) AND ($3::text IS NULL OR $3 = ANY(f.tags))
					   AND ($4::text IS NULL OR f.hash = $4
					     OR strpos(lower(concat_ws(' ', f.name, array_to_string(f.films, ' '))), lower($4)) > 0)
					 ORDER BY f.created_at DESC, f.hash LIMIT $5 OFFSET $6`,
					[await engine(ctx), type ?? null, tag ?? null, q || null, limit, offsetOf(cursor)]
				)
			)
	}),
	defineOp({
		name: 'blob.clear',
		kind: 'mutation',
		description:
			'Takes stored texts (plain text and TypeScript) that nothing uses out of our storage for good, up to `most` at once: only those from before `before`, and none of the last day. Without `really` it only says how many and how large. Pictures, sounds, videos, documents and programs are never touched. There is no way back: ask the person first.',
		input: z.object({
			before: z.iso.date(),
			most: z.number().int().min(1).max(1000).default(1000),
			really: z.boolean().default(false)
		}),
		run: async (ctx, { before, most, really }) => {
			const uses = await engine(ctx);
			if (!really) {
				const [all] = await ctx.db.query<{ files: number; size: number }>(
					`SELECT count(*)::int AS files, coalesce(sum(size), 0) AS size FROM (${OLD}) o`,
					[uses, before]
				);
				return { ...all, cleared: false };
			}
			// The bytes go before the rows are settled: if the storage refuses, the rows stay.
			return tx(ctx, async (q) => {
				const gone = await q<{ hash: string; size: string }>(
					`DELETE FROM blob WHERE hash IN (SELECT hash FROM (${OLD}) o ORDER BY hash LIMIT $3)
					 RETURNING hash, size`,
					[uses, before, most]
				);
				await ctx.files.remove(gone.map((b) => `blobs/${b.hash}`));
				const size = gone.reduce((sum, b) => sum + Number(b.size), 0);
				return { files: gone.length, size, cleared: true };
			});
		}
	})
];
