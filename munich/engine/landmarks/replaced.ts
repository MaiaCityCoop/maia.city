// Which plain bodies a landmark model stands in for. They are found by where they stand and how
// big they are, never by their number, because a new bake may number them differently.
import type { Outline, Ring } from '../../city/outlines';
import { bodiesAtHacker } from '../hacker/seam';
import { bodiesAtStadium } from '../stadium/seam';
import { wiesnBodies } from '../wiesn/seam';
import { FAMOUS } from './famous';
import type { V2 } from './kit/clay';
import { type Patch, square } from './patch';

export const PATCHES: readonly Patch[] = [
	{
		name: 'Frauenkirche',
		ring: [
			[-201, -159],
			[-82, -159],
			[-82, -107],
			[-201, -107]
		]
	},
	{
		name: 'Neues Rathaus',
		ring: [
			[-31, -13],
			[-33, -20],
			[-8, -104],
			[103, -66],
			[97, -53],
			[67, 18]
		]
	},
	{
		name: 'Alter Peter',
		ring: [
			[-1.5, 97],
			[6, 80],
			[40, 86],
			[78, 98],
			[80, 116],
			[68, 122],
			[28, 117],
			[0, 106]
		]
	},
	{
		name: 'Theatinerkirche',
		ring: [
			[80, -527],
			[118, -537],
			[118, -531],
			[107, -489],
			[102, -492],
			[70, -518],
			[70, -526]
		]
	},
	{
		name: 'Altes Rathaus',
		ring: [
			[98, 82],
			[108, 64],
			[116, 69],
			[106, 84]
		],
		most: 700
	},
	{ name: 'Feldherrnhalle', ring: square(136.5, -480, 6) },
	{
		name: 'Isartor',
		ring: [
			[446, 238],
			[462, 228],
			[490, 250],
			[462, 275]
		]
	},
	{
		name: 'Sendlinger Tor',
		ring: [
			[-597, 366],
			[-582, 354],
			[-567, 384],
			[-570, 391],
			[-586, 392]
		]
	},
	{
		name: 'Karlstor',
		ring: [
			[-649, -193],
			[-641, -189],
			[-651, -165],
			[-659, -168]
		]
	},
	{ name: 'Nationaltheater', ring: square(298.7, -240.4, 5), least: 5000 },
	{ name: 'Königsbau', ring: square(210.1, -346, 5), least: 2500 },
	{
		name: 'Heiliggeistkirche',
		ring: [
			[108, 127],
			[123, 106],
			[175, 138],
			[167, 153],
			[150, 157],
			[108, 134]
		]
	},
	{ name: 'Asamkirche', ring: square(-445.1, 243.4, 1.5), least: 280 },
	{ name: 'Dianatempel', ring: square(335.6, -616.5, 4) },
	{ name: 'Siegestor', ring: square(494.2, -1662.4, 5) },
	{ name: 'Staatskanzlei', ring: square(539.9, -550.1, 5), least: 4000 },
	...FAMOUS.map(({ patch }) => patch)
];

export const middleOf = (ring: Ring): V2 => {
	const xs = ring.map((p) => p[0]);
	const zs = ring.map((p) => p[1]);
	return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
};
export const sizeOf = (ring: Ring): number =>
	Math.abs(
		ring.reduce((sum, [x, z], i) => {
			const [u, v] = ring[(i + 1) % ring.length]!;
			return sum + (x * v - u * z) / 2;
		}, 0)
	);

function inside(ring: readonly V2[], [x, z]: V2): boolean {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [[ax, az], [bx, bz]] = [ring[i]!, ring[j]!];
		if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
	}
	return hit;
}

/** The bodies in a patch, by the landmark's name. */
export function bodiesOf(name: string, list: readonly Outline[]): Outline[] {
	const patches = PATCHES.filter((p) => p.name === name);
	return list.filter((o) =>
		patches.some(({ ring, least = 0, most = Infinity }) => {
			if (!inside(ring, middleOf(o.ring))) return false;
			const size = sizeOf(o.ring);
			return size >= least && size <= most;
		})
	);
}

/** The lake brings its beer garden with the house and the stalls, and the old barn beside it. */
const LAKESIDE: readonly V2[][] = [square(1700, -2550, 60), square(1720, -2389, 14)];

/** The plain bodies whose place the lake's own houses take. */
export const atLake = (list: readonly Outline[]): Set<number> =>
	new Set(
		list.filter((o) => LAKESIDE.some((ring) => inside(ring, middleOf(o.ring)))).map((o) => o.i)
	);

/** Opening an archway changes an outline, so the answer is kept from the first time it is asked. */
const known = new WeakMap<readonly Outline[], Set<number>>();

/** The plain bodies this folder's own models take the place of. */
export const atLandmarks = (list: readonly Outline[]): Set<number> =>
	new Set(
		[...new Set(PATCHES.map((p) => p.name))].flatMap((name) => bodiesOf(name, list).map((o) => o.i))
	);

export function replaced(list: readonly Outline[]): Set<number> {
	let gone = known.get(list);
	if (!gone) {
		gone = atLandmarks(list);
		for (const i of wiesnBodies(list)) gone.add(i);
		for (const i of bodiesAtHacker(list)) gone.add(i);
		for (const i of bodiesAtStadium(list)) gone.add(i);
		known.set(list, gone);
	}
	return gone;
}
