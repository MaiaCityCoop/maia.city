import { APPS, EXCEPTIONS, type AppView } from './apps';
import { readBrainRoute, type Kind, type Screen } from './brain-route';
export type View = AppView | keyof typeof EXCEPTIONS;
// I-139: views renamed since; an old link names the old view and lands on the new one. Kept apart
// from the views themselves so the page loads it without loading them.
const RENAMED: Record<string, string> = {
	content: 'stories',
	resources: 'artifacts',
	automations: 'flows'
};

/** The view a ?v= value means today. */
export function canonicalView(v: string): string {
	return Object.hasOwn(RENAMED, v) ? RENAMED[v] : v;
}

export type Route = {
	v: View;
	i: string | null;
	r: string | null;
	g: string | null;
	s: string | null;
	k: Kind | Screen | null;
	m: string | null;
	c: string | null;
	/** I-189: an open identity. */
	p: string | null;
};
export function readRoute(
	search = location.search,
	replace = (query: string) => history.replaceState(null, '', query)
): Route {
	const p = new URLSearchParams(search);
	const i = p.get('i');
	const r = p.get('r');
	const g = p.get('g');
	const s = p.get('s');
	const v = canonicalView(p.get('v') ?? '') as View;
	// I-139: an old link (?v=content) shows the new name in the address bar too.
	if (p.get('v') && p.get('v') !== v) {
		p.set('v', v);
		replace(`?${p}`);
	}
	const brain = readBrainRoute(search);
	return {
		v:
			APPS.some((app) => app.view === v) || Object.hasOwn(EXCEPTIONS, v)
				? v
				: i
					? 'intents'
					: r
						? 'artifacts'
						: g || s
							? 'gates'
							: 'home',
		i,
		r,
		g,
		s,
		k: brain.kind,
		m: brain.memory,
		c: p.get('c'),
		p: p.get('p')
	};
}
