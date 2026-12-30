import * as z from 'zod';
import { title, link, type Write, TXID } from './refs';
import { storeBlob } from './blob-store';
import { defineOp, OpError, type OpContext, one } from './registry';
import { offsetOf, paged, PAGING } from './page';
import { thumbnailFor } from './thumbnails';

/** An artifact to create: exactly one of a link (url) and a stored file (blob_hash). */
export type ArtifactIn = z.infer<typeof artifactIn>;

/**
 * Stores an artifact and links it to `owner`. An artifact is a file we store or a link
 * elsewhere.
 */
export async function attach(ctx: OpContext, owner: string | null, r: ArtifactIn): Promise<Write> {
	if ([r.url, r.blob_hash].filter((v) => v !== undefined).length !== 1)
		throw new OpError(400, 'bad_input: give exactly one of url, blob_hash');
	// An image gets its thumbnail as it is added, so the list shows the picture at once.
	const thumbnail = r.blob_hash ? await thumbnailFor(ctx, r.blob_hash) : null;
	const [w] = await ctx.db.query<Write>(
		`INSERT INTO artifact (id, kind, title, note, url, blob_hash, thumbnail_hash, created_by)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, ${TXID}`,
		[
			crypto.randomUUID(),
			r.kind,
			r.title,
			r.note ?? '',
			r.url ?? null,
			r.blob_hash ?? null,
			thumbnail,
			ctx.user.id
		]
	);
	if (!owner) return w;
	return { id: w.id, txid: await link(ctx, owner, 'artifact', w.id) };
}

export const artifactKind = z.enum([
	'paper',
	'article',
	'doc',
	'issue',
	'design',
	'file',
	'code',
	'video',
	'image',
	'other'
]);
/**
 * A link into our own repository (a PR, a commit, a CI run) is not an artifact: the
 * repository is the record of its own changes.
 */
export const artifactUrl = z
	.url()
	.regex(/^https?:\/\//)
	.max(2000)
	.refine((u) => !/^https?:\/\/(www\.)?github\.com\/MaiaCityCoop\/maia\.city(\/|$|[?#])/i.test(u), {
		message: 'our repository is not an artifact: it keeps its own PRs and commits'
	});
/** What a new artifact points at: a link (url) or a stored file (blob_hash), exactly one. */
export const artifactIn = z.object({
	kind: artifactKind,
	title: title(200),
	note: z.string().max(1000).optional(),
	url: artifactUrl.optional(),
	blob_hash: z
		.string()
		.regex(/^[0-9a-f]{64}$/)
		.optional()
});

export const artifactOps = [
	defineOp({
		name: 'blob.put',
		kind: 'mutation',
		description:
			'Store bytes (base64, max 5 MB) by their BLAKE3 hash, computed here. Storing the same bytes again returns the same hash. Link it with artifact.add.',
		input: z.object({
			base64: z.string(),
			contentType: z.string().max(100).default('application/octet-stream')
		}),
		run: async (ctx, { base64, contentType }) => {
			const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
			return { hash: await storeBlob(ctx, bytes, contentType), size: bytes.length };
		}
	}),
	defineOp({
		name: 'blob.url',
		kind: 'query',
		description:
			'A download link for a blob, by its BLAKE3 hash, and its size. It ends after `seconds`: 60, or up to 6 hours for a video that is read while it plays.',
		input: z.object({
			hash: z.string().regex(/^[0-9a-f]{64}$/),
			seconds: z.number().int().min(1).max(21_600).default(60)
		}),
		run: async (ctx, { hash, seconds }) => {
			const { size } = await one(
				ctx.db.query<{ size: string }>('SELECT size FROM blob WHERE hash = $1', [hash])
			);
			return { url: await ctx.files.downloadUrl(`blobs/${hash}`, seconds), size: Number(size) };
		}
	}),
	defineOp({
		name: 'artifact.add',
		kind: 'mutation',
		description:
			"Add an artifact, optionally linked to an entity (about, such as a story). An artifact is a file we store or a link elsewhere: kind paper, article, doc, issue, file, design, code, video, image, other; exactly one of url and blob_hash (from blob.put). Our repository's PRs, commits and branches are not artifacts.",
		input: artifactIn.extend({ about: z.uuid().optional() }),
		run: async (ctx, { about, ...r }) => attach(ctx, about ?? null, r)
	}),
	defineOp({
		name: 'artifact.list',
		kind: 'query',
		outside: true,
		description:
			'All artifacts, newest first. q finds words in the title, note or URL.' + PAGING(500),
		input: z.object({ q: z.string().max(200).optional(), ...paged(500, 500) }),
		run: (ctx, { q, limit, cursor }) =>
			ctx.db.query(
				`SELECT id, kind, title, note, url, blob_hash, created_at FROM artifact
				 WHERE $1::text IS NULL
				    OR title || ' ' || note || ' ' || coalesce(url, '') ILIKE '%' || $1 || '%'
				 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
				[q ?? null, limit, offsetOf(cursor)]
			)
	})
];
