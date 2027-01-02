// Who uses which stored file, and as what: read from the films, worlds and programs of the engine,
// whose documents only code can open. The rest the database knows itself (blob-library.ts).
import { contentAt, sourceHash } from '../engine';
import { type DocKind, MAIN } from '../shared';
import { rustOf } from './engine-builds';
import { readDoc, versionAt } from './engine-store';
import { mediaOf } from './recipes';
import type { OpContext } from './registry';

export type Use = { hash: string; name: string; tag: string; film: string | null };
type Part = { id?: string; lane?: string; title?: string };

const OF_LANE: Record<string, string> = {
	voice: 'Voice',
	music: 'Soundtrack',
	effect: 'Sound effect'
};

/** What a film, or a world, calls the file that stands at `path` in its settings. */
function useAt(kind: DocKind, film: string, data: Record<string, unknown>, path: string) {
	const [list, id] = path.split('.');
	const parts = Array.isArray(data[list]) ? (data[list] as Part[]) : [];
	const part = parts.find((p) => p?.id === id);
	const name = part?.title || film;
	if (list === 'sounds') return { name, tag: OF_LANE[part?.lane ?? ''] ?? 'Sound effect' };
	if (list === 'clips') return { name, tag: 'Film clip' };
	if (path !== 'thumbnail') return { name: film, tag: 'Cut-out' };
	return { name: film, tag: kind === 'world' ? 'World preview' : 'Film cover' };
}

async function usesOf(ctx: OpContext, id: string): Promise<Use[]> {
	const doc = await readDoc(ctx, id);
	const content = contentAt(doc.graph, versionAt(doc, MAIN));
	if (doc.kind === 'program') {
		const source = sourceHash(await rustOf(ctx, content));
		if (!source) return [];
		const built = await ctx.db.query<{ hash: string }>(
			'SELECT wasm_hash AS hash FROM engine_build WHERE source = $1 AND wasm_hash IS NOT NULL',
			[source]
		);
		return built.map(({ hash }) => ({ hash, name: doc.title, tag: '3D program', film: null }));
	}
	return [...mediaOf(content.data)].flatMap(([hash, paths]) =>
		paths.map((path) => ({
			hash,
			film: doc.title,
			...useAt(doc.kind, doc.title, content.data, path)
		}))
	);
}

/** What was read last, by database: it holds until a document or a build changes. */
const kept = new WeakMap<object, { state: string; uses: Promise<Use[]> }>();

export async function engineUses(ctx: OpContext): Promise<Use[]> {
	const [{ state }] = await ctx.db.query<{ state: string }>(
		`SELECT concat_ws(' ', (SELECT count(*) || max(created_at)::text FROM engine_update),
		   (SELECT max(updated_at) FROM engine_ref), (SELECT count(*) FROM engine_build)) AS state`
	);
	const last = kept.get(ctx.db.pool);
	if (last?.state === state) return last.uses;
	const docs = await ctx.db.query<{ id: string }>(
		`SELECT doc_id AS id FROM engine_ref WHERE name = 'main' AND draft_of IS NULL ORDER BY doc_id`
	);
	const uses = Promise.all(docs.map(({ id }) => usesOf(ctx, id))).then((all) => all.flat());
	kept.set(ctx.db.pool, { state, uses });
	uses.catch(() => kept.delete(ctx.db.pool));
	return uses;
}
