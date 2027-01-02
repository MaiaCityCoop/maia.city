// Playing the engine's documents: one manifest with everything a page needs, each document at its
// exact version, and what a program's Rust was compiled to. Compiling is this server's alone
// (api/engine/sabi.ts), once for each source; the result is kept for everyone.
import { createHash } from 'node:crypto';
import * as z from 'zod';
import {
	ASSETS,
	COMPILER,
	compile,
	contentAt,
	crateOf,
	isProgram,
	linksIn,
	sourceHash
} from '../engine';
import { egress } from '../services';
import {
	type Content,
	linkKey,
	type Link,
	type Loaded,
	MAIN,
	type Manifest,
	MOST_DOCS
} from '../shared';
import { blobHash, storeBlob } from './blob-store';
import { readDoc, versionAt } from './engine-store';
import { defineOp, OpError, type OpContext } from './registry';

/** How long a link in a manifest works: a slow phone gets its bytes, a leaked link is soon dead. */
const LINK_SECONDS = 600;
/** The most programs compiled in a day: each costs some seconds of a function. */
const MOST_A_DAY = 200;

type With = Record<string, string>;
/** All the Rust that a program is compiled from; none for what is no program by itself. `at` shows
 * some of the documents it uses at another version than it says. */
export async function rustOf(ctx: OpContext, { data, files }: Content, at: With = {}) {
	const { type, uses = [] } = data as { type?: string; uses?: { id: string; program: Link }[] };
	if (type === 'code') return {};
	const used = uses.map(async ({ id, program }) => {
		const doc = await readDoc(ctx, program.doc);
		return { id, ...contentAt(doc.graph, versionAt(doc, at[program.doc] ?? program.at)) };
	});
	return crateOf(files, await Promise.all(used));
}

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

/** One file of the compiler: from our own storage, the first time in an environment from its release. */
async function compilerFile(ctx: OpContext, { url, sha256 }: (typeof ASSETS)[number]) {
	const place = `engine/compiler/${sha256}`;
	const file = url.split('/').pop()!;
	const kept = await ctx.files.get(place);
	if (kept) return [file, kept] as const;
	const res = await egress('sabi', url);
	if (!res.ok) throw new Error(`the compiler's release answered ${res.status} for ${file}`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (createHash('sha256').update(bytes).digest('hex') !== sha256)
		throw new Error(`${file} is not the file its release names`);
	await ctx.files.put(place, bytes, 'application/octet-stream');
	return [file, bytes] as const;
}

/** Compiles a source that nobody has, and keeps what became of it. */
async function build(ctx: OpContext, source: string, rust: Record<string, string>) {
	const [{ n }] = await ctx.db.query<{ n: number }>(
		"SELECT count(*)::int AS n FROM engine_build WHERE created_at > now() - interval '1 day'"
	);
	if (n >= MOST_A_DAY) throw new OpError(400, `busy: ${MOST_A_DAY} programs were compiled today`);
	const all = () => Promise.all(ASSETS.map((asset) => compilerFile(ctx, asset)));
	const { wasm, log } = await compile(rust, async () => new Map(await all()));
	const fits = wasm && (await isProgram(wasm));
	const hash = fits ? await storeBlob(ctx, wasm, 'application/wasm') : null;
	await ctx.db.query(
		`INSERT INTO engine_build (source, compiler, wasm_hash, log, created_by)
		 VALUES ($1, $2, $3, $4, $5) ON CONFLICT (source, compiler) DO NOTHING`,
		[
			source,
			COMPILER,
			hash,
			wasm && !fits ? 'It is not a program: it has imports, or no memory.' : log,
			ctx.user.id
		]
	);
}
/** What this process compiles now, by source: whoever asks for the same waits for the same. */
const building = new Map<string, Promise<void>>();

/** What a program's Rust compiled to, compiled now if nobody has yet; undefined: there is none. */
export async function compiled(ctx: OpContext, rust: Record<string, string>) {
	const known = await buildOf(ctx, rust);
	if (!known || known.ok !== null) return known;
	const { source } = known;
	if (!building.has(source))
		building.set(
			source,
			build(ctx, source, rust).finally(() => building.delete(source))
		);
	await building.get(source);
	return buildOf(ctx, rust);
}

async function load(ctx: OpContext, id: string, at: string, others: With): Promise<Loaded> {
	const doc = await readDoc(ctx, id);
	const version = versionAt(doc, at);
	const content = contentAt(doc.graph, version);
	const { kind, title } = doc;
	const build = await buildOf(ctx, await rustOf(ctx, content, others));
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
			'A document with everything it links to, each at its exact version, under one hash that names the whole. For a program: whether its Rust compiled (build.ok; null: not compiled yet, see engine.build) and what the compiler said (build.log). `with` shows some of the documents at another branch or version than their links say, by id: the way to try a branch out without changing anything.',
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
					next.map(({ doc, at }) => load(ctx, doc, input.with[doc] ?? at, input.with))
				);
				found.forEach((doc, i) => (docs[linkKey(next[i])] = doc));
				const links = new Map(found.flatMap((d) => linksIn(d.data)).map((l) => [linkKey(l), l]));
				next = [...links.values()].filter((l) => !docs[linkKey(l)]);
				if (Object.keys(docs).length + next.length > MOST_DOCS)
					throw new OpError(400, `bad_input: it links to more than ${MOST_DOCS} documents`);
			}
			return { hash: identity(docs), root: linkKey(root), docs };
		}
	}),
	defineOp({
		name: 'engine.build',
		kind: 'mutation',
		description:
			"Compile a version of a program's Rust (some 5 to 15 seconds) and keep the result for everyone; what is compiled already is answered at once. ok false: it does not compile, and log is what the compiler said. Call it after you create or edit a program, so nobody who opens it has to wait. A shade program has nothing to compile.",
		input: z.object({ id: z.string().max(63), at: z.string().max(80).default(MAIN) }),
		run: async (ctx, { id, at }) => {
			const doc = await readDoc(ctx, id);
			const rust = await rustOf(ctx, contentAt(doc.graph, versionAt(doc, at)));
			const built = await compiled(ctx, rust);
			if (!built) throw new OpError(400, `bad_input: ${id} has no Rust to compile`);
			return built;
		}
	})
];
