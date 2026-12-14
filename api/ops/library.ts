// The admin dashboard and the artifact library: every artifact, whether a blob we
// store or a link elsewhere, read the same way.
import * as z from 'zod';
import {
	artifactGroup,
	intentColumn,
	columnOf,
	COLUMNS,
	type ArtifactGroup,
	type Column,
	type PostState
} from '../shared';
import { extract, plan } from '../extract';
import { accountFor, AUTHORS_OF } from './identities';
import { NetError } from '../extract';
import { intentKey, intentId, link, type Write } from './intent-edit';
import { artifactKind, artifactUrl } from './artifacts';
import { storeBlob } from './blob-store';
import { IS_OPEN, type IntentState } from '../intent-lifecycle';
import { COLUMN_FIELDS, DELIVERY_FROM, DISPLAY_PHASE } from './delivery';
import { POSTS } from './content';
import { defineOp, OpError, type OpContext, one } from './registry';
import { offsetOf, paged, PAGING } from './page';

const TXID = 'pg_current_xact_id()::text AS txid';
const MAX_TEXT = 256 * 1024;
const uuid = z.uuid();

/** Blob content types whose bytes are shown as text. */
const isText = (type: string) =>
	/^text\//.test(type) || /json|markdown|xml|yaml|toml|javascript|typescript|svg/.test(type);

const ARTIFACT_COLUMNS = `s.id, s.kind, s.title, s.note, s.url, s.blob_hash, s.created_at,
	s.subtype, s.description, s.summary, s.source_hash, s.thumbnail_hash, s.meta, s.status,
	b.size::int AS blob_size, b.content_type AS blob_type,
	(SELECT count(*)::int FROM ref r WHERE r.to_id = s.id AND r.rel = 'artifact') AS refs`;

/** I-169: a 60-second link to each row's thumbnail, for the browser to show it. */
async function withThumbnails<R extends { thumbnail_hash?: string | null }>(
	ctx: OpContext,
	rows: R[]
): Promise<(R & { thumbnail_url: string | null })[]> {
	return Promise.all(
		rows.map(async (r) => ({
			...r,
			thumbnail_url: r.thumbnail_hash
				? await ctx.files.downloadUrl(`blobs/${r.thumbnail_hash}`, 60)
				: null
		}))
	);
}

const utf8 = (text: string) => new TextEncoder().encode(text);

export const libraryOps = [
	defineOp({
		name: 'dashboard.summary',
		kind: 'query',
		description:
			'Counts for the admin dashboard: intents per board column, artifacts by what they are (file, link: the groups of the Artifacts page), trace records, gates, and stories by column with the posts that are live (I-139).',
		input: z.object({}),
		run: async (ctx) => {
			const [intents, artifacts, [totals], stories, [live]] = await Promise.all([
				ctx.db.query<{
					state: IntentState;
					phase: string | null;
					revision_state: string | null;
					claimed: boolean;
					reviewing: string | null;
					worked: boolean | null;
					n: number;
				}>(
					`SELECT i.state,${DISPLAY_PHASE} AS phase,d.state AS revision_state,c.intent_id IS NOT NULL AS claimed,
 ${COLUMN_FIELDS},count(*)::int AS n
 ${DELIVERY_FROM}
 LEFT JOIN claim c ON c.intent_id=i.id AND c.holder IS NOT NULL AND c.expires_at>now()
 WHERE ${IS_OPEN('i.state')} GROUP BY 1,2,3,4,5,6`
				),
				// I-75: grouped by the Artifacts page's own rule; stored blobs that are no artifact
				// (gate sources, run logs) are not counted.
				ctx.db.query<{ blob_hash: string | null; url: string | null; n: number }>(
					`SELECT CASE WHEN blob_hash IS NULL THEN NULL ELSE 'x' END AS blob_hash,
					        CASE WHEN url IS NULL THEN NULL ELSE 'x' END AS url, count(*)::int AS n
					 FROM artifact GROUP BY 1, 2`
				),
				ctx.db.query<{ trace: number; gates: number }>(
					`SELECT (SELECT count(*)::int FROM trace) AS trace, (SELECT count(*)::int FROM gate) AS gates`
				),
				// I-139: each story's post states, for the column it sits in (api/shared/content.ts).
				ctx.db.query<{ states: PostState[] }>(
					`SELECT coalesce(array_agg(post.state) FILTER (WHERE post.state IS NOT NULL), '{}') AS states
					 FROM content_story s LEFT JOIN ${POSTS} ON post.story_id = s.id GROUP BY s.id`
				),
				ctx.db.query<{ posted: number }>(
					`SELECT count(*)::int AS posted FROM ${POSTS} WHERE state = 'posted'`
				)
			]);
			const byColumn: Record<string, number> = {};
			for (const row of intents) {
				const key = intentColumn(row, row.claimed);
				byColumn[key] = (byColumn[key] ?? 0) + row.n;
			}
			const columns = Object.fromEntries(COLUMNS.map((c) => [c, 0])) as Record<Column, number>;
			for (const { states } of stories) columns[columnOf(states).column]++;
			const byGroup: Record<ArtifactGroup, number> = { file: 0, link: 0 };
			for (const r of artifacts) byGroup[artifactGroup(r)] += r.n;
			return {
				intents: byColumn,
				artifacts: byGroup,
				stories: { columns, posted: live.posted },
				...totals
			};
		}
	}),
	defineOp({
		name: 'artifact.library',
		kind: 'query',
		outside: true,
		description:
			"Every artifact, newest first, with its blob size and type and how many things reference it. Filter by kind. An artifact is a file we store or a link elsewhere (I-192): intents, gates and our repository's PRs are not artifacts." +
			PAGING(1000),
		input: z.object({ kind: artifactKind.optional(), ...paged(1000, 1000) }),
		run: async (ctx, { kind, limit, cursor }) =>
			withThumbnails(
				ctx,
				await ctx.db.query<{ thumbnail_hash: string | null }>(
					`SELECT ${ARTIFACT_COLUMNS} FROM artifact s LEFT JOIN blob b ON b.hash = s.blob_hash
					 WHERE $1::text IS NULL OR s.kind = $1 ORDER BY s.created_at DESC, s.id DESC LIMIT $2 OFFSET $3`,
					[kind ?? null, limit, offsetOf(cursor)]
				)
			)
	}),
	defineOp({
		name: 'artifact.get',
		kind: 'query',
		outside: true,
		description:
			'One artifact with its authors (each account it came from and the identity behind it, I-189) and what references it: intents that list it, and trace records that rest on it (with their intents).',
		input: z.object({ id: uuid }),
		run: async (ctx, { id }) => {
			const found = await one(
				ctx.db.query<{ thumbnail_hash: string | null }>(
					`SELECT ${ARTIFACT_COLUMNS} FROM artifact s LEFT JOIN blob b ON b.hash = s.blob_hash WHERE s.id = $1`,
					[id]
				)
			);
			const [artifact] = await withThumbnails(ctx, [found]);
			const [intents, trace, authors] = await Promise.all([
				ctx.db.query(
					`SELECT i.id, 'I-' || i.seq AS name, i.title, i.state FROM ref r JOIN intent i ON i.id = r.from_id
					 WHERE r.to_id = $1 AND r.rel = 'artifact' ORDER BY i.seq`,
					[id]
				),
				ctx.db.query(
					`SELECT t.id, t.kind, t.title, t.at,
					        (SELECT 'I-' || i.seq FROM ref a JOIN intent i ON i.id = a.to_id
					          WHERE a.from_id = t.id AND a.rel = 'about' LIMIT 1) AS intent
					 FROM ref r JOIN trace t ON t.id = r.from_id
					 WHERE r.to_id = $1 AND r.rel = 'artifact' ORDER BY t.at DESC, t.seq DESC`,
					[id]
				),
				ctx.db.query(AUTHORS_OF, [id])
			]);
			return { ...artifact, authors, referenced_by: { intents, trace } };
		}
	}),
	defineOp({
		name: 'artifact.ingest',
		kind: 'mutation',
		outside: true,
		description:
			"Add any http(s) link as an artifact, read from the source (I-169): use it for every link instead of artifact.add. It keeps the original's title, a description of at most 3 sentences, a summary (an overview, then the key points as bullets), the original text (a YouTube transcript, a page's text; read it with blob.text on source_hash) and the thumbnail; the account the source credits (a YouTube channel, the site) becomes its author, an identity (I-189). subtype names the source (youtube, web); status partial means the original could not be read (a video without captions). A link ingested before is returned as it is (deduped: true); refresh: true reads it again. intent links it there.",
		input: z.object({
			url: artifactUrl,
			intent: intentKey.optional(),
			refresh: z.boolean().optional()
		}),
		run: async (ctx, { url, intent, refresh }) => {
			const p = plan(url);
			const owner = intent !== undefined ? await intentId(ctx, intent) : null;
			const [known] = await ctx.db.query<{ id: string }>(
				'SELECT id FROM artifact WHERE url = $1 AND subtype IS NOT NULL',
				[p.url]
			);
			if (known && !refresh) {
				const txid = owner ? await link(ctx, owner, 'artifact', known.id) : undefined;
				const [r] = await ctx.db.query(
					`SELECT id, kind, subtype, title, description, summary, status FROM artifact WHERE id = $1`,
					[known.id]
				);
				return { ...r, txid, deduped: true };
			}
			const got = await extract(ctx, p).catch((e) => {
				if (e instanceof NetError) throw new OpError(400, e.message);
				throw e;
			});
			const source = got.source
				? await storeBlob(ctx, utf8(got.source.text), 'text/markdown; charset=utf-8')
				: null;
			const thumbnail = got.thumbnail
				? await storeBlob(ctx, got.thumbnail.bytes, got.thumbnail.type)
				: null;
			const values = [
				known?.id ?? crypto.randomUUID(),
				got.kind,
				got.title,
				p.url,
				got.subtype,
				got.description,
				got.summary,
				source,
				thumbnail,
				JSON.stringify(got.meta),
				got.status,
				ctx.user.id
			];
			const [w] = await ctx.db.query<Write>(
				`INSERT INTO artifact (id, kind, title, url, subtype, description, summary, source_hash,
				                       thumbnail_hash, meta, status, created_by)
				 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
				 ON CONFLICT (id) DO UPDATE SET kind = $2, title = $3, subtype = $5, description = $6,
				   summary = $7, source_hash = $8, thumbnail_hash = $9, meta = $10, status = $11
				 RETURNING id, ${TXID}`,
				values
			);
			// I-189: the accounts the source credits are its authors, in order, unless a person set
			// the authors already (a refresh never overwrites them).
			const [authored] = await ctx.db.query(
				`SELECT 1 FROM ref WHERE from_id = $1 AND rel = 'author' LIMIT 1`,
				[w.id]
			);
			if (!authored)
				for (const by of got.by) {
					const account = await accountFor(ctx, by.url, by.name, 'ingest');
					if (account) await link(ctx, w.id, 'author', account.id);
				}
			const txid = owner ? await link(ctx, owner, 'artifact', w.id) : w.txid;
			const { kind, subtype, title, description, summary, status } = got;
			return { id: w.id, txid, kind, subtype, title, description, summary, status, deduped: false };
		}
	}),
	defineOp({
		name: 'artifact.update',
		kind: 'mutation',
		description:
			"Correct an artifact's title, note or kind. Its target (url or blob) never changes: add a new artifact instead.",
		input: z.object({
			id: uuid,
			title: z.string().trim().min(1).max(200).optional(),
			note: z.string().max(1000).optional(),
			kind: artifactKind.optional()
		}),
		run: async (ctx, i) => {
			const w = await one(
				ctx.db.query<Write>(
					`UPDATE artifact SET title = coalesce($2, title), note = coalesce($3, note), kind = coalesce($4, kind)
				 WHERE id = $1 RETURNING id, ${TXID}`,
					[i.id, i.title ?? null, i.note ?? null, i.kind ?? null]
				)
			);
			return w;
		}
	}),
	defineOp({
		name: 'blob.text',
		kind: 'query',
		outside: true,
		description: 'The contents of a text blob (Markdown, text, JSON, code; up to 256 KB), by hash.',
		input: z.object({ hash: z.string().regex(/^[0-9a-f]{64}$/) }),
		run: async (ctx, { hash }) => {
			const b = await one(
				ctx.db.query<{ size: string; content_type: string }>(
					'SELECT size, content_type FROM blob WHERE hash = $1',
					[hash]
				)
			);
			if (!isText(b.content_type) || Number(b.size) > MAX_TEXT) throw new OpError(400, 'not_text');
			const bytes = await ctx.files.get(`blobs/${hash}`);
			if (!bytes) throw new OpError(404, 'not_found');
			return { hash, content_type: b.content_type, text: new TextDecoder().decode(bytes) };
		}
	})
];
