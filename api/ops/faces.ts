// Faces: the components avenMAIA's screens in the chat are made of (world facer of
// engine/abi/program.wit). Each is a program of the engine like any other, with versions and
// branches; here they are found, filled, adapted and written. What is new stays its maker's draft
// until that person says it is good, and nothing is shown that was not tried with its own data.
import * as z from 'zod';
import * as v from '../engine';
import { type Data, FACE_WIDTHS, type FaceCell, MAIN, type Screen } from '../shared';
import { compiled, rustOf } from './engine-builds';
import { change, docOf, type Doc, publish, readDoc, versionAt } from './engine-store';
import { replaced } from './engine-texts';
import { title } from './refs';
import { defineOp, one, OpError, type OpContext } from './registry';
import { type Q, tx } from './tx';

const SHELF = 'Faces';
/** The Rust that faces share: letters, boxes, colours, spots. */
const KIT = 'face-kit';
const SOURCE = 'src/lib.rs';
/** The most components one search answers, and the most one screen has. */
const MOST_FOUND = 40;
const MOST_CELLS = 6;
/** What is said of a failure, at most: a compiler can say very much. */
const MOST_LOG = 4_000;

const id = z.string().regex(/^[a-z][a-z0-9-]{1,62}$/, 'an id: a-z, 0-9 and -');
const branch = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, 'a name: a-z, 0-9 and -');
const at = z.string().max(80).default(MAIN).describe('Which of its branches: main if not said');
const data = z.record(z.string(), z.json());

type Use = { id: string; program: { doc: string; at: string } };
type About = { type?: string; uses?: Use[]; face?: { for: string; example: string } };
type Ref = { doc_id: string; name: string; title: string; draft: boolean };

/** What a face is for and the data that shows its shape; null for what is no face. */
function aboutOf(content: { data: Data }) {
	const { type, face } = content.data as About;
	if (type !== 'face' || !face) return null;
	return { for: face.for, example: data.parse(JSON.parse(face.example)) };
}

/** One version of a face; anything else is none. */
function faceAt(doc: Doc, name: string) {
	const version = versionAt(doc, name);
	const content = v.contentAt(doc.graph, version);
	const face = aboutOf(content);
	if (!face) throw new OpError(400, `bad_input: ${doc.id} is not a face`);
	return { version, content, face };
}

const draftsOf = (ctx: OpContext) =>
	ctx.db.query<{ id: string; at: string }>(
		'SELECT doc_id AS id, name AS at FROM engine_ref WHERE draft_of = $1 ORDER BY doc_id, name LIMIT 500',
		[ctx.user.id]
	);

/** How many of these words something says. */
const hits = (words: string[], text: string) =>
	words.filter((w) => text.toLowerCase().includes(w)).length;

async function find(ctx: OpContext, query: string) {
	const refs = await ctx.db.query<Ref>(
		`SELECT r.doc_id, r.name, d.title, r.draft_of IS NOT NULL AS draft
		 FROM engine_ref r JOIN engine_doc d ON d.id = r.doc_id
		 WHERE d.category = $1 AND d.kind = 'program' AND d.archived_at IS NULL AND NOT r.fixed
		   AND (r.draft_of IS NULL OR r.draft_of = $2)
		 ORDER BY r.draft_of IS NULL DESC, r.name = 'main' DESC, d.id, r.name LIMIT 200`,
		[SHELF, ctx.user.id]
	);
	const docs = new Map(
		await Promise.all(
			[...new Set(refs.map((r) => r.doc_id))].map(
				async (name) => [name, await readDoc(ctx, name)] as const
			)
		)
	);
	const faces = refs.flatMap((r) => {
		const doc = docs.get(r.doc_id)!;
		const face = aboutOf(v.contentAt(doc.graph, versionAt(doc, r.name)));
		if (!face) return [];
		return [{ id: r.doc_id, at: r.name, title: r.title, draft: r.draft, ...face }];
	});
	const words = query.toLowerCase().split(/\W+/).filter(Boolean);
	// The best first, and none left out: a word that no component says must not hide them all.
	return faces
		.map((f) => ({ f, n: hits(words, `${f.id} ${f.at} ${f.title} ${f.for}`) }))
		.sort((a, b) => b.n - a.n)
		.slice(0, MOST_FOUND)
		.map(({ f }) => f);
}

/** A face's WASM, compiled now if nobody has yet, or what the compiler said. */
async function wasmOf(
	ctx: OpContext,
	content: v.Edit & { data: Data; files: Record<string, string> }
) {
	const build = await compiled(ctx, await rustOf(ctx, content));
	const wasm = build?.hash ? await ctx.files.get(`blobs/${build.hash}`) : null;
	return { wasm, log: build?.log ?? 'there is nothing to compile' };
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, MOST_LOG);

type Asked = { id: string; at: string; data: Data; half: boolean };
/** One component filled and tried, pinned to the version that was tried. */
async function cellOf(ctx: OpContext, asked: Asked, drafts: { id: string; at: string }[]) {
	const doc = await readDoc(ctx, asked.id);
	const { version, content } = faceAt(doc, asked.at);
	const { wasm, log } = await wasmOf(ctx, content);
	const wrong = (what: string) => new OpError(400, `bad_input: ${asked.id}: ${what}`);
	if (!wasm) throw wrong(`it does not compile: ${log.slice(0, 500)}`);
	await v.tryFace(wasm, asked.data).catch((e) => {
		throw wrong(why(e));
	});
	const draft = drafts.some((d) => d.id === asked.id && d.at === asked.at) ? asked.at : null;
	const { data, half } = asked;
	return { doc: asked.id, at: version, title: doc.title, data, half, draft } satisfies FaceCell;
}

const madeOf = z.object({
	id: id.describe('The component: a new id, or the one you adapt'),
	at: branch
		.default(MAIN)
		.describe('To adapt a component: a new name for your branch of it, such as stacked'),
	title: title(120).optional(),
	for: z.string().trim().min(1).max(300).describe('What it is good for, in one line'),
	example: data.describe('Data that fills it: it is tried with this, and shows others its shape'),
	source: z.string().min(1).max(60_000).optional().describe('All of src/lib.rs'),
	texts: z
		.array(z.object({ old: z.string().min(1).max(20_000), new: z.string().max(60_000) }))
		.min(1)
		.max(50)
		.optional()
		.describe('Instead of source: small changes, each old stands in the source once'),
	message: z.string().trim().min(1).max(500).default('Made for a screen')
});
type Made = z.infer<typeof madeOf>;

const findDoc = (ctx: OpContext, name: string) =>
	readDoc(ctx, name).catch((e) => {
		if (e instanceof OpError && e.status === 404) return null;
		throw e;
	});

/** What the new version says: the component it adapts, or nothing yet, with the changes. */
async function drawnUp(ctx: OpContext, doc: Doc | null, made: Made) {
	const from = doc?.refs.some((r) => r.name === made.at) ? made.at : MAIN;
	const was = doc && faceAt(doc, from).content;
	if (!made.source && !(was && made.texts))
		throw new OpError(400, 'bad_input: source: the whole Rust of a new component');
	const texts = made.texts?.map((t) => ({ file: SOURCE, ...t }));
	const files = made.source
		? { ...was?.files, [SOURCE]: made.source }
		: { ...was!.files, ...replaced(was!.files, texts!) };
	const kit = async (): Promise<Use[]> => {
		const shared = await findDoc(ctx, KIT);
		return shared ? [{ id: 'kit', program: { doc: KIT, at: versionAt(shared, MAIN) } }] : [];
	};
	const uses = (was?.data as About | undefined)?.uses ?? (await kit());
	const face = { for: made.for, example: JSON.stringify(made.example) };
	const content = { files, data: { type: 'face', uses, face } };
	v.checkKind('program', content);
	return { from, content };
}

/** Keeps it as a draft: a new document, or a branch of the one it adapts. */
async function keepDraft(ctx: OpContext, doc: Doc | null, made: Made, from: string, e: v.Edit) {
	const write = async (q: Q, now: Doc, on: string | null) => {
		const next = v.edit(now.graph, on, made.message, e);
		if (!next) return;
		await publish(ctx, q, now, made.at, next);
		await q('UPDATE engine_ref SET draft_of = $3 WHERE doc_id = $1 AND name = $2', [
			made.id,
			made.at,
			ctx.user.id
		]);
	};
	if (doc) return change(ctx, made.id, (q, now) => write(q, now, versionAt(now, from)));
	return tx(ctx, async (q) => {
		const [row] = await q(
			`INSERT INTO engine_doc (id, kind, title, created_by, category)
			 VALUES ($1, 'program', $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id`,
			[made.id, made.title ?? made.id.replaceAll('-', ' '), ctx.user.id, SHELF]
		);
		if (!row) throw new OpError(400, `bad_input: the id ${made.id} is taken`);
		await write(q, await docOf(q, made.id, ctx.user.id), null);
	});
}

async function make(ctx: OpContext, made: Made) {
	const doc = await findDoc(ctx, made.id);
	const mine = (await draftsOf(ctx)).some((d) => d.id === made.id && d.at === made.at);
	if (!doc && made.at !== MAIN)
		throw new OpError(400, `bad_input: at: there is no ${made.id} to adapt; leave at out`);
	if (!mine && doc?.refs.some((r) => r.name === made.at))
		throw new OpError(
			400,
			`bad_input: at: ${made.id} at ${made.at} is shared and stays as it is; name a new branch to adapt it`
		);
	const { from, content } = await drawnUp(ctx, doc, made);
	// txid null: nothing was written, which is what her answer then says.
	const failed = (log: string) => ({ ok: false, saved: false, txid: null, log });
	const { wasm, log } = await wasmOf(ctx, content);
	if (!wasm) return failed(log.slice(0, MOST_LOG));
	const tried = await v.tryFace(wasm, made.example).catch(why);
	if (typeof tried === 'string') return failed(`With its example: ${tried}`);
	const cut = tried.flatMap((f, i) => f.cut.map((c) => `In a box ${FACE_WIDTHS[i]} wide ${c}.`));
	if (cut.length)
		return failed(
			`With its example, text is cut off. Give it a wider box (side 0.5 keeps it in the middle), smaller letters or more lines. ${cut.join(' ')}`.slice(
				0,
				MOST_LOG
			)
		);
	await keepDraft(ctx, doc, made, from, content);
	const high = tried.map((f, i) => `${f.high} high at ${FACE_WIDTHS[i]} wide`).join(', ');
	return { ok: true, saved: true, id: made.id, at: made.at, draft: true, size: high };
}

export const faceOps = [
	defineOp({
		name: 'face.find',
		kind: 'query',
		description:
			'The components a screen in the chat can be made of, those that fit the query best first: for (what each is good for), example (data that fills it: give yours the same shape) and draft (only you see it).',
		input: z.object({ query: z.string().max(200).default('') }),
		run: (ctx, { query }) => find(ctx, query)
	}),
	defineOp({
		name: 'face.show',
		kind: 'query',
		shows: true,
		description: `Shows the admin a screen in the chat: up to ${MOST_CELLS} components from face.find, one under the other, each with your data in the shape of its example; half puts two beside each other. Each is tried with its data first, and an error says what the data lacks. Changes nothing. What the admin picks on it comes back to you as their next message. Say in your answer only what the screen does not show.`,
		input: z.object({
			title: title(120).describe('What the screen is about'),
			cells: z
				.array(z.object({ id, at, data, half: z.boolean().default(false) }))
				.min(1)
				.max(MOST_CELLS)
		}),
		run: async (ctx, { title, cells }): Promise<Screen> => {
			const drafts = await draftsOf(ctx);
			const all: FaceCell[] = [];
			for (const cell of cells) all.push(await cellOf(ctx, cell, drafts));
			return { id: crypto.randomUUID(), title, cells: all };
		}
	}),
	defineOp({
		name: 'face.read',
		kind: 'query',
		description:
			'The Rust of a component (source) and of the kit that all of them use (kit). Read the one that is nearest before you adapt it or write a new one.',
		input: z.object({ id, at }),
		run: async (ctx, input) => {
			const { content, face } = faceAt(await readDoc(ctx, input.id), input.at);
			const crate = await rustOf(ctx, content);
			return { ...input, ...face, source: content.files[SOURCE], kit: crate['src/kit/mod.rs'] };
		}
	}),
	defineOp({
		name: 'face.make',
		kind: 'mutation',
		drafts: true,
		description:
			'A component for what no component shows. To adapt one, give its id, at (a name for your branch) and texts; the original stays as it is. To write a new one, give a new id and source, which begins with mod abi; mod kit; as the one you read does. It is compiled (5 to 15 seconds) and tried with its example; ok false: nothing was saved, and log says what is wrong. Then it is a draft that only the admin you work for sees, until they share it. Call it again with the same id and at to change your draft.',
		input: madeOf.refine((i) => !i.source !== !i.texts, 'source or texts, one of them'),
		run: make
	}),
	defineOp({
		name: 'face.drafts',
		kind: 'query',
		description: 'The components that are still your drafts: nobody else sees them.',
		input: z.object({}),
		run: (ctx) => draftsOf(ctx)
	}),
	defineOp({
		name: 'face.approve',
		kind: 'mutation',
		description:
			'You say that a draft of yours is good: from now on everyone may use it. Only a person may, and only its maker.',
		input: z.object({ id, at }),
		run: async (ctx, input) => {
			await one(
				ctx.db.query(
					`UPDATE engine_ref SET draft_of = NULL, updated_at = now()
					 WHERE doc_id = $1 AND name = $2 AND draft_of = $3 RETURNING name`,
					[input.id, input.at, ctx.user.id]
				),
				'not_found: you have no such draft'
			);
			return { id: input.id };
		}
	})
];
