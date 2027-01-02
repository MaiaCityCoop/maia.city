// A finished document goes from next to live: engine.pack writes it down with everything it links
// to, each in the one version that is used, and engine.unpack puts that up in another environment as
// first versions. The history stays where the work was done. Files (sounds, clips, pictures) go along
// by their hash, and how each was made goes along in words.
import * as z from 'zod';
import * as v from '../engine';
import { config } from '../config';
import { egress } from '../services';
import { type Content, DOC_KINDS, linkKey, type Link, MAIN, MOST_DOCS } from '../shared';
import { blobHash, storeBlob } from './blob-store';
import { docOf, point, publish, readDoc, versionAt } from './engine-store';
import { mediaOf, recipesOf, told, withRecipes } from './recipes';
import { defineOp, OpError, type OpContext } from './registry';
import { type Q, tx } from './tx';

/** How long a pack's links work, and how long one call fetches files. */
const LINK_SECONDS = 3600;
const FETCH_MS = 20_000;
/** What the first version here says of itself; whoever works on it here says something else. */
const CAME = 'As it was on next';

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const name = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/);
const packed = z.object({
	root: z.string(),
	docs: z
		.array(
			z.object({
				id: z.string().regex(/^[a-z][a-z0-9-]{1,62}$/),
				kind: z.enum(DOC_KINDS),
				title: z.string().min(1).max(120),
				category: z.string().max(40).nullable(),
				/** main first; a fixed one is a version that some link names. */
				versions: z
					.array(
						z.object({
							...{ name, fixed: z.boolean(), data: z.record(z.string(), z.json()) },
							files: z.record(z.string(), z.string())
						})
					)
					.min(1)
			})
		)
		.min(1)
		.max(MOST_DOCS),
	files: z.array(z.object({ hash, type: z.string(), url: z.url(), how: z.string().min(1) }))
});
type Pack = z.infer<typeof packed>;
type PackedDoc = Pack['docs'][number];
type PackedVersion = PackedDoc['versions'][number];

/** The same value with every link in it at the name its version has in the pack. */
function renamed(value: unknown, names: Map<string, string>): unknown {
	if (Array.isArray(value)) return value.map((one) => renamed(one, names));
	if (!value || typeof value !== 'object') return value;
	const { doc, at } = value as Partial<Link>;
	if (typeof doc === 'string' && typeof at === 'string')
		return { ...value, at: names.get(linkKey({ doc, at })) };
	return Object.fromEntries(Object.entries(value).map(([k, one]) => [k, renamed(one, names)]));
}

/** Everything that a document needs, by link. */
async function closure(ctx: OpContext, root: Link) {
	const found = new Map<string, Link & { content: Content }>();
	for (let next = [root]; next.length; ) {
		const read = await Promise.all(
			next.map(async (link) => {
				const doc = await readDoc(ctx, link.doc);
				return { ...link, content: v.contentAt(doc.graph, versionAt(doc, link.at)) };
			})
		);
		for (const one of read) found.set(linkKey(one), one);
		const links = new Map(
			read.flatMap((r) => v.linksIn(r.content.data)).map((l) => [linkKey(l), l])
		);
		next = [...links.values()].filter((l) => !found.has(linkKey(l)));
		if (found.size + next.length > MOST_DOCS)
			throw new OpError(400, `bad_input: it links to more than ${MOST_DOCS} documents`);
	}
	return found;
}

const short = (content: Content) =>
	`v-${blobHash(new TextEncoder().encode(JSON.stringify(content))).slice(0, 12)}`;

async function docsOf(ctx: OpContext, root: Link): Promise<PackedDoc[]> {
	const found = await closure(ctx, root);
	// A branch keeps its name; a version that a link names gets a fixed one; what was asked for is main.
	const names = new Map(
		[...found].map(([key, { doc, at, content }]) => {
			const asked = doc === root.doc && at === root.at;
			return [key, asked ? MAIN : v.isVersion(at) ? short(content) : at];
		})
	);
	const docs = new Map<string, PackedVersion[]>();
	for (const [key, { doc, at, content }] of found) {
		const data = renamed(content.data, names) as Content['data'];
		const one = { name: names.get(key)!, fixed: v.isVersion(at), data, files: content.files };
		if (one.name === MAIN) one.fixed = false;
		docs.set(doc, [...(docs.get(doc) ?? []), one]);
	}
	const rows = await ctx.db.query<Omit<PackedDoc, 'versions'>>(
		'SELECT id, kind, title, category FROM engine_doc WHERE id = ANY($1) ORDER BY id',
		[[...docs.keys()]]
	);
	return rows.map((row) => {
		const versions = docs.get(row.id)!;
		const main = versions.find((one) => one.name === MAIN) ?? {
			...{ ...versions[0], name: MAIN, fixed: false }
		};
		return { ...row, versions: [main, ...versions.filter((one) => one !== main)] };
	});
}

async function filesOf(ctx: OpContext, docs: PackedDoc[]): Promise<Pack['files']> {
	const named = [...mediaOf(docs).keys()];
	const recipes = new Map((await recipesOf(ctx, named)).map((r) => [r.hash, r]));
	const blobs = await ctx.db.query<{ hash: string; type: string }>(
		'SELECT hash, content_type AS type FROM blob WHERE hash = ANY($1) ORDER BY hash',
		[named]
	);
	return Promise.all(
		blobs.map(async (blob) => {
			const r = recipes.get(blob.hash);
			const how = r?.how ?? `fal ${r?.model ?? 'unknown'}: ${JSON.stringify(r?.input ?? null)}`;
			const url = await ctx.files.downloadUrl(`blobs/${blob.hash}`, LINK_SECONDS);
			return { ...blob, url, how: how.slice(0, 20_000) };
		})
	);
}

async function fetched(url: string) {
	const res = await egress('next', url, { redirect: 'error' });
	if (!res.ok) throw new OpError(400, `bad_input: next answered ${res.status}`);
	return new Uint8Array(await res.arrayBuffer());
}
async function read(url: string): Promise<Pack> {
	let said: unknown;
	try {
		said = JSON.parse(new TextDecoder().decode(await fetched(url)));
	} catch (e) {
		if (e instanceof OpError) throw e;
		throw new OpError(400, 'bad_input: no pack');
	}
	const got = packed.safeParse(said);
	if (got.success) return got.data;
	const [{ path, message }] = got.error.issues;
	throw new OpError(400, `bad_input: ${path.join('.')}: ${message}`);
}

/** Takes the files in that are not here yet, for as long as one call may last; answers how many wait. */
async function take(ctx: OpContext, files: Pack['files']) {
	const here = await ctx.db.query<{ hash: string }>('SELECT hash FROM blob WHERE hash = ANY($1)', [
		files.map((f) => f.hash)
	]);
	const waiting = files.filter((f) => !here.some((h) => h.hash === f.hash));
	const end = Date.now() + FETCH_MS;
	while (waiting.length && Date.now() < end) {
		await Promise.all(
			waiting.splice(0, 4).map(async (file) => {
				const bytes = await fetched(file.url);
				if (blobHash(bytes) !== file.hash)
					throw new OpError(400, `bad_input: ${file.hash} arrived as something else`);
				await storeBlob(ctx, bytes, file.type, config.fal.maxFile);
			})
		);
	}
	return waiting.length;
}

/** One document, each of its versions on top of what is there; answers what became of it. */
async function put(ctx: OpContext, q: Q, one: PackedDoc, over: boolean) {
	const [added] = await q(
		`INSERT INTO engine_doc (id, kind, title, created_by, category) VALUES ($1, $2, $3, $4, $5)
		 ON CONFLICT DO NOTHING RETURNING id`,
		[one.id, one.kind, one.title, ctx.user.id, one.category]
	);
	const doc = await docOf(q, one.id, ctx.user.id, true);
	if (doc.kind !== one.kind) throw new OpError(400, `bad_input: ${one.id} is a ${doc.kind} here`);
	let main = doc.refs.find((r) => r.name === MAIN)?.version ?? null;
	let changed = false;
	for (const { name: called, fixed, data, files } of one.versions) {
		const ref = doc.refs.find((r) => r.name === called);
		if (ref && fixed) continue;
		if (ref && !over && v.history(doc.graph, ref.version)[0].message !== CAME) {
			const same = JSON.stringify(v.contentAt(doc.graph, ref.version));
			if (same === JSON.stringify({ data, files })) continue;
			const why = `${one.id} (${called}) was changed here: over says that the pack counts`;
			throw new OpError(400, `bad_input: ${why}`);
		}
		const on = ref?.version ?? main;
		const gone = on ? Object.keys(v.contentAt(doc.graph, on).files) : [];
		const edit: v.Edit = {
			data,
			files: { ...Object.fromEntries(gone.map((f) => [f, null])), ...files }
		};
		const made = v.edit(doc.graph, on, CAME, edit);
		if (made) await withRecipes(q, data);
		const version = made ? await publish(ctx, q, doc, called, made) : on!;
		if (!made && !ref) await point(ctx, q, { id: one.id, name: called, version, fixed });
		if (called === MAIN) main = version;
		changed ||= !!made || !ref;
	}
	const held = one.versions.filter((o) => o.fixed).map((o) => o.name);
	if (changed && held.length)
		await q('UPDATE engine_ref SET fixed = true WHERE doc_id = $1 AND name = ANY($2)', [
			one.id,
			held
		]);
	return added ? 'added' : changed ? 'changed' : 'same';
}

export const enginePackOps = [
	defineOp({
		name: 'engine.pack',
		kind: 'mutation',
		description:
			'Writes a finished document (a film) down with everything it links to, each in the version that is used and in no other, to put it up in another environment: give the `url` there to engine.unpack within the hour. Nothing changes here.',
		input: z.object({ id: z.string().max(63), at: z.string().max(80).default(MAIN) }),
		run: async (ctx, { id, at }) => {
			const docs = await docsOf(ctx, { doc: id, at });
			const files = await filesOf(ctx, docs);
			const bytes = new TextEncoder().encode(JSON.stringify({ root: id, docs, files }));
			const key = `packs/${blobHash(bytes)}`;
			await ctx.files.put(key, bytes, 'application/json');
			const url = await ctx.files.downloadUrl(key, LINK_SECONDS);
			return { url, docs: docs.length, files: files.length };
		}
	}),
	defineOp({
		name: 'engine.unpack',
		kind: 'mutation',
		description:
			"Puts up what engine.pack wrote down on next: files first (`left` says how many still wait: call it again until it is 0), then all documents or none. What is new starts with one version; what came from next before and was left alone gets the pack's; what was changed here since is refused, unless `over` says that the pack counts (the older versions stay in the history). `builds` names the programs to compile now with engine.build.",
		input: z.object({ url: z.url().max(4000), over: z.boolean().default(false) }),
		run: async (ctx, { url, over }) => {
			const pack = await read(url);
			const left = await take(ctx, pack.files);
			const done = { left, added: [] as string[], changed: [] as string[] };
			if (left) return { ...done, builds: [] };
			const from: string[] = [];
			await told(
				ctx,
				pack.files.map((f) => ({ hash: f.hash, how: f.how, run: null, from }))
			);
			await tx(ctx, async (q) => {
				for (const one of pack.docs) {
					const became = await put(ctx, q, one, over);
					if (became !== 'same') done[became].push(one.id);
				}
			});
			const builds = pack.docs.flatMap(({ id, versions }) =>
				versions.filter((one) => one.files['src/lib.rs']).map((one) => ({ id, at: one.name }))
			);
			return { ...done, builds };
		}
	})
];
