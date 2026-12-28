// What a phone may hold of everything that comes and goes with the eye: the one table of the lid.
// A part that moves over to the stream (STREAMING.md) gets its line here, and what it held for good
// until then is gone. All that streams shares one pot, which is smaller than all lines together:
// nobody is in the beer garden and on the Oktoberfest at once.
import type { Rung } from '../small';
import type { PartName } from '../solid/register';
import { plus, type Weight } from './contract';
import type { TileFiles } from './houses';

const MB = 1e6;

/** The near houses, with the relief of the walls around whoever stands there. */
export const HOUSES: Weight = { card: 28 * MB, page: 0 };

/** Hedges and flower beds, with the twigs and flowers around the eye: 1.6 MB where most are near. All
 * trees and all furniture stand outside the lid, for they never go (growing.ts). */
export const GREEN: Weight = { card: 2 * MB, page: 0 };

/** The ground around the eye with its kerbs, and the lawns the page is asked for all the time
 * (gates/stream-ground-card.test.ts walks to the heaviest places). */
export const GROUND: Weight = { card: 8 * MB, page: 5.6 * MB };

/** The walls along the rivers around the eye, and the numbers that boats and swimmers ask for
 * (gates/stream-water-card.test.ts walks there). The water's own pictures always take the same room
 * where there is water, and stand outside the lid (water/basin.ts). */
export const WATER: Weight = { card: 2 * MB, page: 3.2 * MB };

/** The small parts of the bridges and buildings by the water that are near, and their bodies
 * (gates/stream-riverside.test.ts looks for the heaviest place). As they look from afar all of them
 * stand for good, outside the lid. */
export const RIVERSIDE: Weight = { card: 15 * MB, page: 5.7 * MB };

/** The famous buildings share that line: nowhere is there much of both, and Marienplatz with its
 * churches weighs what the Deutsches Museum does (gates/stream-landmarks.test.ts looks everywhere). */
export const LANDMARKS: Weight = RIVERSIDE;

/** What stands in one place or a few and is built when somebody comes near: the most each may ever
 * weigh, whoever sits there and whatever the hour (gates/stream-sites.test.ts weighs them). These
 * names are the switch, too: a phone's city builds none of them at the opening. */
export const SITES = {
	'beer garden and temple hill': { card: 13 * MB, page: 12 * MB },
	'Friedensengel and Muffatwerk': { card: 2 * MB, page: 3 * MB },
	'park furniture by the Isar': { card: 2 * MB, page: 4 * MB },
	'sports ground on a roof': { card: 1 * MB, page: 4 * MB },
	'viaduct at Candidplatz': { card: 2 * MB, page: 3 * MB },
	'S-Bahn at Ostbahnhof': { card: 6.5 * MB, page: 7 * MB },
	Hackerbrücke: { card: 17 * MB, page: 7 * MB },
	games: { card: 6 * MB, page: 5.5 * MB },
	'Stadium on Grünwalder Straße': { card: 21.5 * MB, page: 4 * MB },
	Theresienwiese: { card: 6.5 * MB, page: 4 * MB }
} as const satisfies Partial<Record<PartName, Weight>>;
export type SiteName = keyof typeof SITES;
/** The same for the pieces some of them fall into (pieces.ts), each on top of the place itself. */
export const PIECES = {
	'people on the Hackerbrücke': { card: 9 * MB, page: 6 * MB },
	'crowd in the stadium': { card: 15.5 * MB, page: 6 * MB },
	'match in the stadium': { card: 5 * MB, page: 20 * MB },
	Oktoberfest: { card: 24 * MB, page: 25 * MB },
	'people at the Oktoberfest': { card: 12 * MB, page: 6 * MB },
	// With the one picture of all words in the tents, which comes and goes with it.
	'hall of a tent': { card: 24.5 * MB, page: 11 * MB }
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

/** The lid of the houses and of the places. Any place fits under it with the houses around it, the
 * fair with somebody in a tent being the heaviest, and wherever none is near, the houses keep to
 * their own share and the rest stays free. */
export const BUILT: Weight = { card: 75.5 * MB, page: 46 * MB };
/** The lid itself, for all that streams: ground, rivers and what stands by them, hedges and beds. */
export const POT: Weight = [GREEN, GROUND, WATER, RIVERSIDE].reduce(
	(all, line) => plus(all, line),
	BUILT
);

/** What is all over the city and still built once, around the place the page opened at. Beyond it
 * the page has to open anew (ui/travel.ts). Whoever lets one of these stream takes it out here, and
 * whoever takes out the last one has taken away the reload. */
export const BOUND: readonly PartName[] = [];

/** What of the list is not built there because the files of the tiles bring the same (growing.ts). */
const grownBy = ({ green, stone }: Partial<TileFiles>): PartName[] => [
	...(green ? (['trees'] as const) : []),
	...rising(stone)
];
/** The parts whose buildings all stand from the beginning, wherever the page opens (stone/). */
export const rising = (stone: TileFiles['stone'] = {}): PartName[] =>
	STONES.filter((name) => stone[name]);
const STONES = ['riverside', 'landmarks'] as const satisfies PartName[];

/** Places that come in several pieces, each with a weight and a reach of its own (parcels.ts). */
export const PIECED: readonly PartName[] = [
	...(['lake and Seehaus', 'Eisbach wave', 'Isar walk, south'] as const),
	...(['Isar walk, north', 'people on the Isar walk, north'] as const)
];

const NONE: ReadonlySet<PartName> = new Set();
const ALL: ReadonlySet<PartName> = new Set([...(Object.keys(SITES) as SiteName[]), ...PIECED]);
type Which = { rung?: Rung; tiles?: Partial<TileFiles> };
/** Whether anything streams in a city out of these files, wherever it opens. */
export const streams = ({ rung, tiles }: Which): boolean => !!rung && !!tiles;
/** The parts the opening leaves out there: those that come and go by themselves, which the smallest
 * city has none of at all, and those that stand all over the city in another way (growing.ts). */
export const coming = (files: Which): ReadonlySet<PartName> =>
	streams(files)
		? new Set([...(files.rung === 'bare' ? NONE : ALL), ...grownBy(files.tiles!)])
		: NONE;
