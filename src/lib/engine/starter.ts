// The first documents of an environment that has none, from engine/starter. They are published
// through the same ops as everything after them; from then on the environment's own are the ones
// that count, and these are never read again.
import type { DocKind } from '../../../api/shared';
import { op } from '../data.svelte';

const FILES = import.meta.glob<string>('/engine/starter/**/*.{json,rs,wgsl}', {
	query: '?raw',
	import: 'default'
});
/** What is linked to comes before what links to it. */
const ORDER: DocKind[] = ['program', 'asset', 'world', 'timeline'];

export async function publishStarter(there: readonly string[], say: (line: string) => void) {
	const docs = new Map<string, Record<string, string>>();
	for (const [path, read] of Object.entries(FILES)) {
		const [id, ...rest] = path.replace('/engine/starter/', '').split('/');
		docs.set(id, { ...docs.get(id), [rest.join('/')]: await read() });
	}
	const all = [...docs]
		.map(([id, { 'doc.json': doc, ...files }]) => ({ id, files, ...JSON.parse(doc) }))
		.filter((d) => !there.includes(d.id))
		.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
	for (const doc of all) {
		say(`Publishing ${doc.title}…`);
		await op('engine.create', doc);
	}
}
