// The Library's shelves: every document of the engine but the films, by the category it says it is
// of. Which categories there are is up to those who publish; what nobody placed goes by its kind.
import type { DocKind, DocRow } from '../../../api/shared';

const BY_KIND: Record<Exclude<DocKind, 'timeline'>, string> = {
	asset: 'Things',
	program: 'Programs',
	world: 'Worlds'
};
export type Shelf = { name: string; docs: DocRow[] };

export function shelvesOf(docs: readonly DocRow[]): Shelf[] {
	const all = new Map<string, DocRow[]>();
	for (const doc of docs) {
		if (doc.kind === 'timeline') continue;
		const name = doc.category ?? BY_KIND[doc.kind];
		all.set(name, [...(all.get(name) ?? []), doc]);
	}
	// What has a shape of its own to show stands before what others are made with.
	const shown = (d: DocRow) => Number(d.kind === 'program');
	const order = (a: DocRow, b: DocRow) => shown(a) - shown(b) || a.title.localeCompare(b.title);
	return [...all]
		.map(([name, on]) => ({ name, docs: on.sort(order) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
