// Playing the engine's documents: one manifest with everything a page needs, each document at its
// exact version, and what a program's Rust was compiled to. Compiling itself is the browser's:
// whoever first opens a new source builds it (api/engine/compiler.ts) and the result is kept for
// everyone after.
import { createHash } from 'node:crypto';
import * as z from 'zod';
import {
	ASSETS,
	COMPILER,
	contentAt,
	isProgram,
	linksIn,
	RELEASE_URL,
	sourceHash
} from '../engine';
import { egress } from '../services';
import { linkKey, type Link, type Loaded, MAIN, type Manifest } from '../shared';
import { blobHash, storeBlob } from './blob-store';
import { readDoc, versionAt } from './engine-store';
import { defineOp, OpError, type OpContext } from './registry';

/** How long a link in a manifest works: a slow phone gets its bytes, a leaked link is soon dead. */
const LINK_SECONDS = 600;
/** The most documents one manifest may name. */
const MOST = 100;
const HASH = z.string().regex(/^[0-9a-f]{64}$/);

async function buildOf(ctx: OpContext, files: Record<string, string>): Promise<Loaded['build']> {
	const source = sourceHash(files);
	if (!source) return undefined;
	const [row] = await ctx.db.query<{ wasm_hash: string | null; log: string }>(
		'SELECT wasm_hash, log FROM engine_build WHERE source = $1 AND compiler = $2',
		[source, COMPILER]
	);
	const hash = row?.wasm_hash ?? null;
	const url = hash ? await ctx.files.downloadUrl(`blobs/${hash}`, LINK_SECONDS) : null;
	return { source, ok: row ? !!hash : null, hash, url, log: row?.log ?? '' };
}

async function load(ctx: OpContext, id: string, at: string): Promise<Loaded> {
	const doc = await readDoc(ctx, id);
	const version = versionAt(doc, at);
	const content = contentAt(doc.graph, version);
	const { kind, title } = doc;
	const build = await buildOf(ctx, content.files);
	return { id, kind, title, version, ...content, ...(build ? { build } : {}) };
}

/** What makes the picture, and nothing that changes from one call to the next (the links). */
const identity = (docs: Record<string, Loaded>) =>
	blobHash(
		new TextEncoder().encode(
			JSON.stringify(
				Object.keys(docs)
					.sort()
					.map((key) => [docs[key].id, docs[key].version, docs[key].build?.hash ?? ''])
			)
		)
	);

export const engineBuildOps = [
	defineOp({
		name: 'engine.load',
		kind: 'query',
		description:
			'A document with everything it links to, each at its exact version, under one hash that names the whole. For a program: whether its Rust compiled (build.ok; null: nobody has opened it yet) and what the compiler said (build.log). `with` shows some of the documents at another branch or version than their links say, by id: the way to try a branch out without changing anything.',
		input: z.object({
			id: z.string().max(63),
			at: z.string().max(80).default(MAIN),
			with: z.record(z.string().max(63), z.string().max(80)).default({})
		}),
		run: async (ctx, input): Promise<Manifest> => {
			const root = { doc: input.id, at: input.at };
			const docs: Record<string, Loaded> = {};
			let next = [root];
			while (next.length) {
				const found = await Promise.all(
					next.map(({ doc, at }) => load(ctx, doc, input.with[doc] ?? at))
				);
				found.forEach((doc, i) => (docs[linkKey(next[i])] = doc));
				const links = new Map(found.flatMap((d) => linksIn(d.data)).map((l) => [linkKey(l), l]));
				next = [...links.values()].filter((l) => !docs[linkKey(l)]);
				if (Object.keys(docs).length + next.length > MOST)
					throw new OpError(400, `bad_input: it links to more than ${MOST} documents`);
			}
			return { hash: identity(docs), root: linkKey(root), docs };
		}
	}),
	defineOp({
		name: 'engine.built',
		kind: 'mutation',
		description:
			"Keep what compiling a program's source gave: its WASM (base64), or without it why it failed (log). Refused when the module asks for anything from outside. The page that compiles calls this.",
		input: z.object({
			source: HASH,
			base64: z.string().optional(),
			log: z.string().max(20_000).default('')
		}),
		run: async (ctx, { source, base64, log }) => {
			let hash: string | null = null;
			if (base64 !== undefined) {
				const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
				if (!(await isProgram(bytes)))
					throw new OpError(400, 'bad_input: not a program: it has imports, or no memory');
				hash = await storeBlob(ctx, bytes, 'application/wasm');
			}
			await ctx.db.query(
				`INSERT INTO engine_build (source, compiler, wasm_hash, log, created_by)
				 VALUES ($1, $2, $3, $4, $5)
				 ON CONFLICT (source, compiler) DO UPDATE SET wasm_hash = $3, log = $4
				 WHERE engine_build.wasm_hash IS NULL`,
				[source, COMPILER, hash, log, ctx.user.id]
			);
			return { hash };
		}
	}),
	defineOp({
		name: 'engine.compiler',
		kind: 'mutation',
		description:
			"Links to the engine's compiler (Sabi, pinned), by file. The first call in an environment fetches it from its release, checks it and keeps it in our own storage.",
		input: z.object({ file: z.enum(ASSETS.map((a) => a.file)) }),
		run: async (ctx, { file }) => {
			const asset = ASSETS.find((a) => a.file === file)!;
			const place = `engine/compiler/${asset.sha256}`;
			const [kept] = await ctx.db.query('SELECT 1 FROM engine_compiler WHERE sha256 = $1', [
				asset.sha256
			]);
			if (!kept) {
				const res = await egress('sabi', `${RELEASE_URL}/${file}`);
				if (!res.ok) throw new Error(`the compiler's release answered ${res.status} for ${file}`);
				const bytes = new Uint8Array(await res.arrayBuffer());
				if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256)
					throw new Error(`${file} is not the file its release names`);
				await ctx.files.put(place, bytes, 'application/octet-stream');
				await ctx.db.query(
					'INSERT INTO engine_compiler (sha256, file) VALUES ($1, $2) ON CONFLICT DO NOTHING',
					[asset.sha256, file]
				);
			}
			const url = await ctx.files.downloadUrl(place, LINK_SECONDS);
			return { url, key: asset.key, size: asset.size };
		}
	})
];
