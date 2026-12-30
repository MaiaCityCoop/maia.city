import { APPS, EXCEPTIONS, PARKED, type AppView } from './apps';
export type View = AppView | keyof typeof EXCEPTIONS;
// Views renamed since; an old link names the old view and lands on the new one. Kept apart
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
	r: string | null;
	/** An open mail. */
	m: string | null;
	c: string | null;
	/** An open identity. */
	p: string | null;
};
export function readRoute(
	search = location.search,
	replace = (query: string) => history.replaceState(null, '', query)
): Route {
	const p = new URLSearchParams(search);
	const r = p.get('r');
	const v = canonicalView(p.get('v') ?? '') as View;
	// An old link (?v=content) shows the new name in the address bar too.
	if (p.get('v') && p.get('v') !== v) {
		p.set('v', v);
		replace(`?${p}`);
	}
	return {
		v:
			!PARKED.includes(v) && (APPS.some((app) => app.view === v) || Object.hasOwn(EXCEPTIONS, v))
				? v
				: r
					? 'artifacts'
					: 'home',
		r,
		m: p.get('m'),
		c: p.get('c'),
		p: p.get('p')
	};
}
