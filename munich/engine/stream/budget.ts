// What a phone may hold of everything that comes and goes with the eye: the one table of the lid.
// A part that moves over to the stream (STREAMING.md) gets its line here, and what it held for good
// until then is gone. All that streams shares one pot, which is smaller than all lines together:
// nobody is in the beer garden and on the Oktoberfest at once.
import type { Rung } from '../small';
import type { PartName } from '../solid/register';
import type { Weight } from './contract';

const MB = 1e6;

/** The near houses, with the relief of the walls around whoever stands there. */
export const HOUSES: Weight = { card: 28 * MB, page: 0 };

/** What stands in one place or a few and is built when somebody comes near: the most each may ever
 * weigh, whoever sits there and whatever the hour (gates/stream-sites.test.ts weighs them). These
 * names are the switch, too: a phone's city builds none of them at the opening. */
export const SITES = {
	'beer garden and temple hill': { card: 13 * MB, page: 12 * MB },
	'Friedensengel and Muffatwerk': { card: 2 * MB, page: 3 * MB },
	'park furniture by the Isar': { card: 2 * MB, page: 4 * MB },
	'sports ground on a roof': { card: 1 * MB, page: 4 * MB },
	'viaduct at Candidplatz': { card: 2 * MB, page: 3 * MB },
	'S-Bahn at Ostbahnhof': { card: 5 * MB, page: 6 * MB },
	Hackerbrücke: { card: 17 * MB, page: 7 * MB },
	games: { card: 6 * MB, page: 4 * MB },
	'Stadium on Grünwalder Straße': { card: 10 * MB, page: 4 * MB },
	Theresienwiese: { card: 6 * MB, page: 4 * MB }
} as const satisfies Partial<Record<PartName, Weight>>;
export type SiteName = keyof typeof SITES;
/** The same for the pieces some of them fall into (pieces.ts), each on top of the place itself. */
export const PIECES = {
	'people on the Hackerbrücke': { card: 9 * MB, page: 6 * MB },
	'crowd in the stadium': { card: 8 * MB, page: 6 * MB },
	'match in the stadium': { card: 6 * MB, page: 4 * MB },
	Oktoberfest: { card: 20 * MB, page: 12 * MB },
	'people at the Oktoberfest': { card: 8 * MB, page: 6 * MB },
	'hall of a tent': { card: 14 * MB, page: 8 * MB }
} as const satisfies Record<string, Weight>;
export type PieceName = keyof typeof PIECES;

/** Metres from which a place is built, if it draws nothing of itself as far away as a small city
 * reaches (reachOf in engine/pocket.ts). The garden is seen from 620 on. */
export const COMES: Partial<Record<SiteName, number>> = {
	'beer garden and temple hill': 720,
	'Stadium on Grünwalder Straße': 800,
	// Counted from points along the field (ALONG in engine/wiesn/pieces.ts).
	Theresienwiese: 700,
	Hackerbrücke: 700,
	games: 170
};

/** The lid itself, for all that streams. Any place fits under it with the houses around it, and
 * wherever none is near, the houses keep to their own share and the rest stays free. */
export const POT: Weight = { card: 56 * MB, page: 30 * MB };

/** What is all over the city and still built once, around the place the page opened at. Beyond it
 * the page has to open anew (ui/travel.ts). Whoever lets one of these stream takes it out here, and
 * whoever takes out the last one has taken away the reload. */
export const BOUND: readonly string[] = [
	...['kerbs', 'meadow', 'rivers', 'trees', 'street furniture', 'people', 'stops', 'traffic']
];

const NONE: ReadonlySet<PartName> = new Set();
const ALL: ReadonlySet<PartName> = new Set(Object.keys(SITES) as SiteName[]);
type Which = { rung?: Rung; tiles?: unknown; lake?: string };
/** Whether anything streams in a city out of these files. A page that opens at the lake is built as
 * before: the lake takes 93 MB by itself, and has to stream before the houses beside it can. */
export const streams = ({ rung, tiles, lake }: Which): boolean => !!rung && !!tiles && !lake;
/** The parts that come and go by themselves there. The smallest city has none of them at all. */
export const coming = (files: Which): ReadonlySet<PartName> =>
	streams(files) && files.rung !== 'bare' ? ALL : NONE;
