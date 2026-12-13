// I-154: one way in. There is no menu at the top: every app opens from its Dashboard card, and the
// nav pill's home button leads back to the Dashboard. This list is the one registry of the apps.
// I-158: the Dashboard is a composed bento grid. Each app's size and group live here, not in the
// page: a feature card spans two columns (and two rows on the desktop grid), a wide one two
// columns, a small one one; on one column every card is one row.
// The order below is the reading order and is packed without holes at every grid width (BENTO).

export type AppView =
	| 'intents'
	| 'artifacts'
	| 'gates'
	| 'brain'
	| 'stories'
	| 'members'
	| 'identities'
	| 'membership'
	| 'inbox'
	| 'flows';

/** The drawn icons a card may show (each one is an IconName of Icon.svelte). Kept here, not
 *  imported, so plain TypeScript (gates, tests) reads this file without the Svelte compiler. */
export type AppIcon =
	| 'working'
	| 'file'
	| 'gauge'
	| 'memory'
	| 'story'
	| 'people'
	| 'mail'
	| 'badge'
	| 'path'
	| 'link';

export type AppSize = 'feature' | 'wide' | 'small';

export type App = {
	view: AppView;
	title: string;
	icon: AppIcon;
	/** The eyebrow over the title: the group the app belongs to. */
	group: string;
	/** One short line: what the app holds. */
	line: string;
	size: AppSize;
	/** The navy accent card (one on the grid). */
	accent?: boolean;
	/** Who may open it: admins only, or anyone signed in. */
	who: 'admin' | 'anyone';
};

export const APPS: readonly App[] = [
	{
		view: 'intents',
		title: 'Intents',
		icon: 'working',
		group: 'Work',
		line: 'Every piece of work, from the first idea to live.',
		size: 'feature',
		who: 'admin'
	},
	{
		view: 'stories',
		title: 'Stories',
		icon: 'story',
		group: 'Voice',
		line: 'What happened, told on each platform.',
		size: 'feature',
		who: 'admin'
	},
	{
		view: 'artifacts',
		title: 'Artifacts',
		icon: 'file',
		group: 'Library',
		line: 'Files and links the work rests on.',
		size: 'small',
		accent: true,
		who: 'admin'
	},
	{
		view: 'gates',
		title: 'Skills',
		icon: 'gauge',
		group: 'Law',
		line: 'What must hold before work counts.',
		size: 'small',
		who: 'admin'
	},
	{
		view: 'brain',
		title: 'Brain',
		icon: 'memory',
		group: 'Memory',
		line: 'What every agent remembers and believes.',
		size: 'wide',
		who: 'admin'
	},
	{
		view: 'members',
		title: 'Members',
		icon: 'people',
		group: 'People',
		line: 'Who is in, and with which role.',
		size: 'wide',
		who: 'admin'
	},
	{
		view: 'identities',
		title: 'Identities',
		icon: 'link',
		group: 'People',
		line: 'Every author: people, agents, coops, their accounts.',
		size: 'wide',
		who: 'admin'
	},
	{
		view: 'inbox',
		title: 'Inbox',
		icon: 'mail',
		group: 'Mail',
		line: 'Every mail in and out.',
		size: 'wide',
		who: 'admin'
	},
	{
		view: 'flows',
		title: 'Flows',
		icon: 'path',
		group: 'Work',
		line: 'Every flow as it runs: states, numbers, one route.',
		size: 'small',
		who: 'admin'
	},
	{
		view: 'membership',
		title: 'Citizenship',
		icon: 'badge',
		group: 'Yours',
		line: 'Your membership, your plan, what you paid.',
		size: 'small',
		who: 'anyone'
	}
];

/** The apps a person with this role may open, in the Dashboard's order. */
export function appsFor(role: string | undefined): App[] {
	return APPS.filter((a) => a.who === 'anyone' || role === 'admin');
}

/** The grid at each width: columns, and the smallest viewport width that gets them. The
 *  Dashboard's CSS uses exactly these breakpoints (gates/dashboard-bento.test.ts holds to it). */
export const BENTO = [
	{ name: 'desktop', columns: 4, from: 900 },
	{ name: 'tablet', columns: 2, from: 560 },
	{ name: 'mobile', columns: 1, from: 0 }
] as const;

/** A card's column and row span on a grid of `columns`. */
export function span(size: AppSize, columns: number): { cols: number; rows: number } {
	if (columns === 1) return { cols: 1, rows: 1 };
	if (size === 'feature') return { cols: 2, rows: columns >= 4 ? 2 : 1 };
	if (size === 'wide') return { cols: 2, rows: 1 };
	return { cols: 1, rows: 1 };
}

/**
 * Places the cards as CSS grid's sparse auto-placement does (row by row, each card at the first
 * cell it fits at or after the previous one) and returns the rows used and the empty cells left
 * inside them. A composed grid has none.
 */
export function pack(sizes: readonly AppSize[], columns: number): { rows: number; holes: number } {
	const filled: boolean[][] = [];
	const free = (r: number, c: number) => !filled[r]?.[c];
	const fits = (r: number, c: number, s: { cols: number; rows: number }) => {
		if (c + s.cols > columns) return false;
		for (let dr = 0; dr < s.rows; dr++)
			for (let dc = 0; dc < s.cols; dc++) if (!free(r + dr, c + dc)) return false;
		return true;
	};
	let cursor = 0;
	for (const size of sizes) {
		const s = span(size, columns);
		let at = cursor;
		while (!fits(Math.floor(at / columns), at % columns, s)) at++;
		const r = Math.floor(at / columns);
		const c = at % columns;
		for (let dr = 0; dr < s.rows; dr++) {
			filled[r + dr] ??= [];
			for (let dc = 0; dc < s.cols; dc++) filled[r + dr][c + dc] = true;
		}
		cursor = at + s.cols;
	}
	const rows = filled.length;
	let holes = 0;
	for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) if (free(r, c)) holes++;
	return { rows, holes };
}

/** I-196: the views that are not apps, and the title the top bar shows on each. */
export const EXCEPTIONS = {
	home: 'Maia City',
	game: 'Game',
	journey: 'Journey',
	// I-236: your own account, for everyone signed in; reached from the account menu.
	profile: 'Profile'
} as const;

/** The top bar's title for a route: the app's title here, or a named exception's. A detail view
 *  may name its record instead (the shell's title slot). */
export function routeTitle(view: string): string {
	return (
		APPS.find((a) => a.view === view)?.title ??
		EXCEPTIONS[view as keyof typeof EXCEPTIONS] ??
		EXCEPTIONS.home
	);
}
