// One way in. There is no menu at the top: every app opens from its Dashboard card, and the
// nav pill's home button leads back to the Dashboard. This list is the one registry of the apps.
// The Dashboard is a composed bento grid. Each app's size and group live here, not in the
// page: a feature card spans two columns (and two rows on the desktop grid), a wide one two
// columns, a small one one; on one column every card is one row.
// The order below is the reading order and is packed without holes at every grid width (BENTO).

export type AppView =
	| 'league'
	| 'artifacts'
	| 'stories'
	| 'members'
	| 'identities'
	| 'membership'
	| 'nominations'
	| 'inbox'
	| 'flows'
	| 'playground'
	| 'assets'
	| 'timelines';

/** The drawn icons a card may show (each one is an IconName of Icon.svelte). Kept here, not
 *  imported, so plain TypeScript (gates, tests) reads this file without the Svelte compiler. */
export type AppIcon =
	| 'file'
	| 'memory'
	| 'story'
	| 'people'
	| 'mail'
	| 'badge'
	| 'path'
	| 'link'
	| 'play'
	| 'cube'
	| 'frame';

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
	/** The ink accent card (one on the grid). */
	accent?: boolean;
	/** Who may open it: admins only, or anyone signed in. */
	who: 'admin' | 'anyone';
};

export const APPS: readonly App[] = [
	{
		view: 'league',
		title: 'Solarpunk League',
		icon: 'people',
		group: 'League',
		line: 'The new front page, as visitors see it.',
		size: 'feature',
		who: 'admin'
	},
	{
		view: 'playground',
		title: 'Playground',
		icon: 'play',
		group: 'Worlds',
		line: 'A small living world: a game of chess that plays itself.',
		size: 'feature',
		who: 'admin'
	},
	{
		view: 'assets',
		title: 'Library',
		icon: 'cube',
		group: 'Worlds',
		line: 'All that worlds are made of, shelf by shelf.',
		size: 'wide',
		who: 'admin'
	},
	{
		view: 'timelines',
		title: 'Timelines',
		icon: 'frame',
		group: 'Worlds',
		line: 'Films and shorts, played live from their worlds.',
		size: 'wide',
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
		view: 'flows',
		title: 'Flows',
		icon: 'path',
		group: 'Work',
		line: 'Every flow as it runs: states, numbers, one route.',
		size: 'small',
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
		size: 'small',
		who: 'admin'
	},
	{
		view: 'nominations',
		title: 'Submissions',
		icon: 'badge',
		group: 'League',
		line: 'Every startup nominated, and by whom.',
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

/** Levels 3 to 5 (invitation, citizenship, village) wait for their own time (Samuel, 2026-12-30):
 *  built, and shown nowhere. Taking a view off this list brings it back. */
export const PARKED: readonly string[] = ['membership', 'game', 'journey'];

/** The apps a person with this role may open, in the Dashboard's order. */
export function appsFor(role: string | undefined): App[] {
	return APPS.filter((a) => !PARKED.includes(a.view) && (a.who === 'anyone' || role === 'admin'));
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

/** The views that are not apps, and the title the top bar shows on each. */
export const EXCEPTIONS = {
	home: 'Maia City',
	game: 'Game',
	journey: 'Journey',
	// The way in: signing up, then nominating a startup, one question at a time.
	nominate: 'Nominate',
	signin: 'Sign in',
	// Your own account, for everyone signed in; reached from the account menu.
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
