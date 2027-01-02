// Where the engine's documents are kept: their updates and branches in Postgres, read into Loro
// and written back, one transaction per change. The versions themselves are api/engine's.
import * as v from '../engine';
import type { Conflict, DocKind, DocRef } from '../shared';
import { agentName } from '../principal';
import { one, OpError, type OpContext } from './registry';
import { type Q, tx } from './tx';

export type Doc = {
	id: string;
	kind: DocKind;
	title: string;
	graph: ReturnType<typeof v.open>;
	refs: DocRef[];
};
const DOC = 'SELECT id, kind, title FROM engine_doc WHERE id = $1';
/** A draft is its maker's alone, and to everyone else it is not there. */
const REFS = `SELECT name, version, fixed, updated_at FROM engine_ref
	WHERE doc_id = $1 AND (draft_of IS NULL OR draft_of = $2)
	ORDER BY name = 'main' DESC, updated_at DESC, name`;

/** A document with its whole graph and the branches that `user` may see; `lock` keeps others from
 * moving its branches meanwhile. */
export async function docOf(q: Q, id: string, user: string, lock = false): Promise<Doc> {
	const row = await one(
		q<Pick<Doc, 'id' | 'kind' | 'title'>>(lock ? `${DOC} FOR UPDATE` : DOC, [id]),
		`not_found: there is no ${id}`
	);
	const updates = await q<{ bytes: string }>('SELECT bytes FROM engine_update WHERE doc_id = $1', [
		id
	]);
	const graph = v.open(updates.map((u) => new Uint8Array(Buffer.from(u.bytes, 'base64'))));
	return { ...row, graph, refs: await q<DocRef>(REFS, [id, user]) };
}
/** A document of which nothing may be seen is none. */
function seen(doc: Doc) {
	if (!doc.refs.length) throw new OpError(404, `not_found: there is no ${doc.id}`);
	return doc;
}
export const readDoc = async (ctx: OpContext, id: string) =>
	seen(await docOf((sql, params) => ctx.db.query(sql, params) as never, id, ctx.user.id));

/** The version that a branch, a fixed name or a version itself means. */
export function versionAt(doc: Doc, at: string): string {
	const ref = doc.refs.find((r) => r.name === at);
	if (ref) return ref.version;
	if (v.isVersion(at) && v.has(doc.graph, at)) return at;
	throw new OpError(404, `not_found: ${doc.id} has no branch or version ${at}`);
}

/** The branch a change goes to. */
export function branchOf(doc: Doc, name: string): string {
	const ref = doc.refs.find((r) => r.name === name);
	if (!ref) throw new OpError(404, `not_found: ${doc.id} has no branch ${name}`);
	if (ref.fixed) throw new OpError(400, `bad_input: ${name} is a fixed version, not a branch`);
	return ref.version;
}

/** Moves a branch, or begins it. Another's draft has its name to itself, seen or not. */
export async function point(
	ctx: OpContext,
	q: Q,
	to: { id: string; name: string; version: string; fixed?: boolean }
) {
	const [moved] = await q(
		`INSERT INTO engine_ref (doc_id, name, version, fixed) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (doc_id, name) DO UPDATE SET version = $3, updated_at = now()
		 WHERE engine_ref.draft_of IS NULL OR engine_ref.draft_of = $5 RETURNING name`,
		[to.id, to.name, to.version, to.fixed ?? false, ctx.user.id]
	);
	if (!moved) throw new OpError(400, `bad_input: the name ${to.name} is taken`);
}

async function keep(ctx: OpContext, q: Q, id: string, made: v.Made) {
	const { user } = ctx;
	await q(
		`INSERT INTO engine_update (doc_id, peer, bytes, author, author_name, agent)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		[
			id,
			made.peer,
			Buffer.from(made.update).toString('base64'),
			user.id,
			user.name,
			user.agent ? (agentName(user) ?? 'agent') : null
		]
	);
}

/** A checked version, kept, and the branch moved to it. */
export async function publish(ctx: OpContext, q: Q, doc: Doc, branch: string, made: v.Made) {
	v.checkKind(doc.kind, v.contentAt(doc.graph, made.version));
	await keep(ctx, q, doc.id, made);
	await point(ctx, q, { id: doc.id, name: branch, version: made.version });
	return made.version;
}

export type Take = 'into' | 'from' | 'both';
export type Merge = { into: string; from: string; message: string; take?: Take };
/** What both sides changed since they parted. */
export function clashes({ graph }: Doc, into: string, from: string): Conflict[] {
	const base = v.common(graph, into, from);
	const [a, b] = [into, from].map((at) => v.compare(graph, base, v.fork(graph, at)));
	return v.conflicts(a, b);
}
/** One side's word on every place both changed; with 'both', what Loro made of the two. */
function settled({ graph }: Doc, found: Conflict[], m: Merge): v.Edit {
	if (!m.take || m.take === 'both') return {};
	const side = v.contentAt(graph, m[m.take]);
	const fix = {
		files: {} as Record<string, string | null>,
		set: [] as { path: string; value?: unknown }[]
	};
	for (const { path } of found) {
		const file = path.replace(/:\d+$/, '');
		if (file !== path) fix.files[file] = side.files[file] ?? null;
		else if (!path.endsWith('[]')) fix.set.push({ path, value: valueAt(side.data, path) });
	}
	return fix;
}
function valueAt(data: unknown, path: string) {
	let here = data;
	for (const name of path.split('.')) {
		const item = (i: { id?: unknown } | null) => i?.id === name;
		here = Array.isArray(here) ? here.find(item) : (here as Record<string, unknown>)?.[name];
	}
	return here;
}

/** Merges `from` into the branch `name`, or answers the conflicts and changes nothing. */
export async function mergeInto(ctx: OpContext, q: Q, doc: Doc, name: string, m: Merge) {
	const found = clashes(doc, m.into, m.from);
	if (found.length && !m.take) return { version: m.into, conflicts: found };
	const made = v.merge(doc.graph, { ...m, fix: settled(doc, found, m) });
	return { version: await publish(ctx, q, doc, name, made), conflicts: found };
}

/** One change to one document, alone. */
export const change = <T>(ctx: OpContext, id: string, fn: (q: Q, doc: Doc) => Promise<T>) =>
	tx(ctx, async (q) => fn(q, seen(await docOf(q, id, ctx.user.id, true))));
