// The engine's documents (programs, assets, worlds, timelines), all versioned the same way: every
// edit is a version on a branch, main is the one each document starts with, and branches are
// compared, merged and reverted without the ops knowing what is in them.
import * as z from 'zod';
import * as v from '../engine';
import { DOC_KINDS, type DocRow, MAIN, type Version } from '../shared';
import { offsetOf, paged, pageOf, PAGING } from './page';
import { defineOp, OpError } from './registry';
import { title } from './refs';
import {
	branchOf,
	change,
	clashes,
	docOf,
	mergeInto,
	point,
	publish,
	readDoc,
	versionAt
} from './engine-store';
import { replaced, textsOf } from './engine-texts';
import { withRecipes } from './recipes';
import { tx } from './tx';

const id = z.string().regex(/^[a-z][a-z0-9-]{1,62}$/, 'an id: a-z, 0-9 and -');
const branch = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, 'a branch: a-z, 0-9 and -');
const at = z.string().max(80).default(MAIN).describe('A branch, a fixed name or a version');
const message = z.string().trim().min(1).max(500).describe('What changed and why, in one line');
const path = z.string().regex(/^[\w-]+(\/[\w-]+)*\.\w+$/, 'a path such as src/lib.rs');
const category = z
	.string()
	.trim()
	.min(1)
	.max(40)
	.describe('The shelf of the Library it is on, such as Grounds: one that is there, or a new one');
const files = z.record(path, z.string().max(400_000).nullable());
const data = z.record(z.string(), z.unknown());

export const engineOps = [
	defineOp({
		name: 'engine.docs',
		kind: 'query',
		description:
			"The engine's documents with their branches: program (Rust or WGSL), asset (a program with its settings and materials), world, timeline (shots of a world, or drawn). archived: true lists those put away instead." +
			PAGING(200),
		input: z.object({
			kind: z.enum(DOC_KINDS).optional(),
			archived: z.boolean().default(false),
			...paged(200, 500)
		}),
		run: (ctx, { kind, archived, limit, cursor }) =>
			ctx.db.query<DocRow>(
				`SELECT d.id, d.kind, d.title, d.category, (
				   SELECT json_agg(json_build_object('name', r.name, 'version', r.version,
				     'fixed', r.fixed, 'updated_at', r.updated_at)
				     ORDER BY r.name = 'main' DESC, r.updated_at DESC, r.name)
				   FROM engine_ref r WHERE r.doc_id = d.id
				     AND (r.draft_of IS NULL OR r.draft_of = $5)) AS refs
				 FROM engine_doc d WHERE ($1::text IS NULL OR d.kind = $1)
				   AND (d.archived_at IS NOT NULL) = $4
				   AND EXISTS (SELECT FROM engine_ref r WHERE r.doc_id = d.id
				     AND (r.draft_of IS NULL OR r.draft_of = $5))
				 ORDER BY d.kind, d.id LIMIT $2 OFFSET $3`,
				[kind ?? null, limit, offsetOf(cursor), archived, ctx.user.id]
			)
	}),
	defineOp({
		name: 'engine.read',
		kind: 'query',
		description:
			'One version of a document: data (its settings), files (its source by path) and its branches. Send the version back as `on` when you edit.',
		input: z.object({ id, at }),
		run: async (ctx, input) => {
			const doc = await readDoc(ctx, input.id);
			const version = versionAt(doc, input.at);
			const { kind, title, refs } = doc;
			return { id: doc.id, kind, title, version, refs, ...v.contentAt(doc.graph, version) };
		}
	}),
	defineOp({
		name: 'engine.create',
		kind: 'mutation',
		description:
			'A new document with its first version on the branch main. A program has data.type grow, step, gate, shade, look or face (a component of a screen in the chat: face.make writes one); shade has surface.wgsl, a look (a world names one as look) has light.wgsl and a file for each of data.passes (and may name in data.apart one setting that mostly stands at 0 or 1, such as day: each end then has cheaper shaders of its own), the others src/lib.rs. Rust that several share is a program of type code; whoever uses it names it in data.uses ([{ id: kit, program }]) and says mod kit;. A timeline without a world is drawn: its draws name programs of type draw, and each of its shots a scene. A shot may instead be another timeline, { id, timeline: { doc, at }, seconds }: it stands there with all it holds, so what several films share (an outro) is one document, with form snippet. What the film itself says (founder, board, month) holds, what it leaves open that timeline may say. One timeline can have variants: a line, sound, clip, light or pill with when: { founders: one } is there only while the film says settings: { founders: one }. A key in a shot of a timeline may have light, { sun, sky, look }, which goes from key to key as the camera does; look has settings of the look its world names. An asset may name a look too, in which the Library shows it. Read one of the same kind first and copy its shape.',
		input: z.object({
			id,
			kind: z.enum(DOC_KINDS),
			title: title(120),
			category: category.optional(),
			message: message.default('First version'),
			data,
			files: files.default({})
		}),
		run: (ctx, input) =>
			tx(ctx, async (q) => {
				const [row] = await q(
					`INSERT INTO engine_doc (id, kind, title, created_by, category)
					 VALUES ($1, $2, $3, $4, $5)
					 ON CONFLICT DO NOTHING RETURNING id`,
					[input.id, input.kind, input.title, ctx.user.id, input.category ?? null]
				);
				if (!row) throw new OpError(400, `bad_input: there is a ${input.id} already`);
				const doc = await docOf(q, input.id, ctx.user.id);
				const made = v.edit(doc.graph, null, input.message, input as v.Edit);
				if (!made) throw new OpError(400, 'bad_input: a document starts with something in it');
				await withRecipes(q, v.contentAt(doc.graph, made.version).data);
				return { id: input.id, version: await publish(ctx, q, doc, MAIN, made) };
			})
	}),
	defineOp({
		name: 'engine.edit',
		kind: 'mutation',
		description:
			'A new version on a branch. files: whole new texts by path (null removes one); texts: small changes instead, in order, each { file, old, new } with an old that stands in the file once; set: single settings by path, an item of a list by its id ("shots.knight.seconds"; no value removes it; a list of ids puts the items in that order); data: all settings at once. Only what differs is written. Say with `on` which version you read: if the branch has moved on, your edit is merged, and where both changed the same place nothing is written and you get the conflicts.',
		input: z.object({
			id,
			branch: branch.default(MAIN),
			on: z.string().max(80).optional(),
			message,
			files: files.optional(),
			texts: textsOf(path).optional(),
			data: data.optional(),
			set: z
				.array(z.object({ path: z.string().min(1).max(200), value: z.unknown().optional() }))
				.max(200)
				.optional()
		}),
		run: (ctx, input) =>
			change(ctx, input.id, async (q, doc) => {
				const head = branchOf(doc, input.branch);
				const on = input.on ? versionAt(doc, input.on) : head;
				const small = input.texts && replaced(v.contentAt(doc.graph, on).files, input.texts);
				const edit = { ...input, files: { ...small, ...input.files } } as v.Edit;
				const made = v.edit(doc.graph, on, input.message, edit);
				if (!made) return { version: head, conflicts: [], changed: false };
				const [now, before] = [made.version, on].map((x) => v.contentAt(doc.graph, x).data);
				await withRecipes(q, now, before);
				if (on === head || v.holds(doc.graph, on, head))
					return {
						version: await publish(ctx, q, doc, input.branch, made),
						conflicts: [],
						changed: true
					};
				const found = clashes(doc, head, made.version);
				if (found.length) return { version: head, conflicts: found, changed: false };
				await publish(ctx, q, doc, input.branch, made);
				const both = { into: head, from: made.version, message: `Bring in: ${input.message}` };
				return { ...(await mergeInto(ctx, q, doc, input.branch, both)), changed: true };
			})
	}),
	defineOp({
		name: 'engine.history',
		kind: 'query',
		description:
			'The versions that lead to a branch or version, newest first, with who made each and why.' +
			PAGING(100),
		input: z.object({ id, at, ...paged(100, 500) }),
		run: async (ctx, { limit, cursor, ...input }): Promise<Version[]> => {
			const doc = await readDoc(ctx, input.id);
			const steps = pageOf(v.history(doc.graph, versionAt(doc, input.at)), limit, cursor);
			const who = await ctx.db.query<{
				peer: string;
				author_name: string;
				agent: string | null;
				created_at: string;
			}>(
				`SELECT peer, author_name, agent, created_at FROM engine_update
				 WHERE doc_id = $1 AND peer = ANY($2)`,
				[input.id, steps.map((s) => s.peer)]
			);
			const by = new Map(who.map((w) => [w.peer, w]));
			return steps.map(({ peer, ...step }) => {
				const w = by.get(peer)!;
				return { ...step, author: w.author_name, agent: w.agent, at: w.created_at };
			});
		}
	}),
	defineOp({
		name: 'engine.diff',
		kind: 'query',
		description:
			'What differs from one version to another: settings by path, files by their lines. conflicts are the places both changed since they parted, as a merge of from into to would find them.',
		input: z.object({ id, from: at, to: at }),
		run: async (ctx, input) => {
			const doc = await readDoc(ctx, input.id);
			const [from, to] = [versionAt(doc, input.from), versionAt(doc, input.to)];
			const changes = v.compare(doc.graph, v.fork(doc.graph, from), v.fork(doc.graph, to));
			return { from, to, ...changes, conflicts: clashes(doc, to, from) };
		}
	}),
	defineOp({
		name: 'engine.branch',
		kind: 'mutation',
		description:
			'A new branch of a document that starts at a branch or version; with fixed, a name for exactly that version, which never moves.',
		input: z.object({ id, name: branch, at, fixed: z.boolean().default(false) }),
		run: (ctx, input) =>
			change(ctx, input.id, async (q, doc) => {
				if (doc.refs.some((r) => r.name === input.name))
					throw new OpError(400, `bad_input: ${input.id} has a branch ${input.name} already`);
				const version = versionAt(doc, input.at);
				await point(ctx, q, { id: input.id, name: input.name, version, fixed: input.fixed });
				return { name: input.name, version };
			})
	}),
	defineOp({
		name: 'engine.merge',
		kind: 'mutation',
		description:
			'Bring a branch or version (from) into a branch (into, main by default). Where both changed the same place it changes nothing and answers the conflicts; run it again with take: into or from (that side wins there) or both (what the merge made of the two).',
		input: z.object({
			id,
			from: z.string().max(80),
			into: branch.default(MAIN),
			message: message.optional(),
			take: z.enum(['into', 'from', 'both']).optional()
		}),
		run: (ctx, input) =>
			change(ctx, input.id, async (q, doc) => {
				const [into, from] = [branchOf(doc, input.into), versionAt(doc, input.from)];
				if (v.holds(doc.graph, into, from)) return { version: into, conflicts: [], merged: false };
				const text = input.message ?? `Merge ${input.from} into ${input.into}`;
				const m = { into, from, message: text, take: input.take };
				const done = await mergeInto(ctx, q, doc, input.into, m);
				return { ...done, merged: done.version !== into };
			})
	}),
	defineOp({
		name: 'engine.rename',
		kind: 'mutation',
		description:
			'Another title for a document, another category (null: none), or both. Its id, its versions and what links to it stay as they are.',
		input: z
			.object({ id, title: title(120).optional(), category: category.nullable().optional() })
			.refine((i) => i.title !== undefined || i.category !== undefined, 'a title or a category'),
		run: (ctx, input) =>
			change(ctx, input.id, async (q) => {
				await q(
					`UPDATE engine_doc SET title = COALESCE($2, title),
					 category = CASE WHEN $3 THEN $4 ELSE category END WHERE id = $1`,
					[input.id, input.title ?? null, input.category !== undefined, input.category ?? null]
				);
				return { id: input.id };
			})
	}),
	defineOp({
		name: 'engine.archive',
		kind: 'mutation',
		description:
			'Puts a document away: it leaves the lists, and nothing of it is lost. What links to it still plays, and archived: false brings it back.',
		input: z.object({ id, archived: z.boolean().default(true) }),
		run: (ctx, input) =>
			change(ctx, input.id, async (q) => {
				await q('UPDATE engine_doc SET archived_at = CASE WHEN $2 THEN now() END WHERE id = $1', [
					input.id,
					input.archived
				]);
				return { id: input.id };
			})
	}),
	defineOp({
		name: 'engine.revert',
		kind: 'mutation',
		description:
			'A new version on a branch that holds exactly what an older version held. Nothing in between is lost.',
		input: z.object({ id, branch: branch.default(MAIN), to: z.string().max(80) }),
		run: (ctx, input) =>
			change(ctx, input.id, async (q, doc) => {
				const [head, to] = [branchOf(doc, input.branch), versionAt(doc, input.to)];
				const [{ message }] = v.history(doc.graph, to);
				const made = v.revert(doc.graph, head, to, `Back to: ${message}`);
				if (!made) return { version: head, changed: false };
				return { version: await publish(ctx, q, doc, input.branch, made), changed: true };
			})
	})
];
