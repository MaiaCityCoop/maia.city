// Neon Realtime follows tables only: a live query that reads a view is refused. The views stay
// declared once, in the database; a live query carries the ones it reads as CTEs of its own.
export type View = { schema: string; name: string; definition: string };

/** Every view of ours, oldest first: a view only reads views created before it. */
export const VIEWS_SQL = `SELECT n.nspname AS schema, c.relname AS name, pg_get_viewdef(c.oid) AS definition
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE c.relkind='v' AND n.nspname='delivery' ORDER BY c.oid`;

/** The query with every view it reads, directly or through another view, as a CTE. */
export function inlineViews(sql: string, views: View[]): string {
	const named = (v: View) => new RegExp(`\\b${v.schema}\\.${v.name}\\b`, 'g');
	const ctes: string[] = [];
	let body = sql;
	for (const v of views.toReversed()) {
		if (![body, ...ctes].some((text) => text.search(named(v)) >= 0)) continue;
		ctes.unshift(`${v.name} AS (${v.definition.trim().replace(/;$/, '')})`);
	}
	if (!ctes.length) return sql;
	for (const v of views) {
		body = body.replace(named(v), v.name);
		ctes.forEach((text, i) => (ctes[i] = text.replace(named(v), v.name)));
	}
	return `WITH ${ctes.join(',\n')}\n${body}`;
}
