// What a document in view consists of: every document it links to, by kind and name.
import { type DocKind, type Loaded, MAIN } from '../../../api/shared';

const KINDS: [DocKind, string][] = [
	['timeline', 'Films'],
	['world', 'Worlds'],
	['asset', 'Assets'],
	['program', 'Programs']
];

type Part = { id: string; title: string; at: string };

/** `at` says at which branch or version each is used; main goes without saying. */
export function partsOf(
	docs: Pick<Loaded, 'id' | 'kind' | 'title'>[],
	root: string,
	at: (id: string) => string
): { heading: string; parts: Part[] }[] {
	const said = (where: string) => (where.includes('@') ? 'one version' : where);
	return KINDS.map(([kind, heading]) => ({
		heading,
		parts: docs
			.filter((d) => d.kind === kind && d.id !== root)
			.map(({ id, title }) => ({ id, title, at: at(id) === MAIN ? '' : said(at(id)) }))
			.sort((a, b) => a.title.localeCompare(b.title))
	})).filter((k) => k.parts.length);
}
