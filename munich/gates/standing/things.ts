// Trees, shrubs, beds and street furniture: does each stand on ground that suits it, clear of walls
// and of each other, and at the height of the land there?
import type { Surface } from '../../city/layers';
import type { Thing, ThingKind } from '../../engine/people/catalog';
import { populate } from '../../engine/people/plan';
import { readPlots } from '../../engine/plants/beds';
import { SPECIES } from '../../engine/plants/species';
import { deckAt, lay } from '../../engine/riverside/decks';
import type { Fault } from './faults';
import { beside, nameAt, surfaceAt } from './ground';
import { deepIn, Grid } from './plan';
import { baked, land, numbers, once, walls } from './town';

export type Plant = { x: number; z: number; tall: number; kind: string; row: number };

const plantsOf = (at: ArrayLike<number>, sizes: ArrayLike<number>, wide: number, skip: number) =>
	Array.from(
		{ length: sizes.length / 3 },
		(_, i): Plant => ({
			x: at[i * wide + skip]! / 100,
			z: at[i * wide + skip + 1]! / 100,
			tall: sizes[i * 3 + 1]! / 10,
			kind: SPECIES[sizes[i * 3]!]!,
			row: i
		})
	);
export const trees = once(() => {
	const { at, trees: sizes } = numbers(baked().props.arrays);
	return plantsOf(at!, sizes!, 3, 1);
});
export const shrubs = once(() => {
	const { bushAt, bushes } = numbers(baked().props.arrays);
	return plantsOf(bushAt!, bushes!, 2, 0);
});

export const town = once(() => populate({ baked: baked(), height: land(), walls: walls() }));

/** Metres from its middle that a thing is solid at knee height. */
const SOLID: Partial<Record<ThingKind, number>> = {
	...{ mast: 0.12, candelabra: 0.15, cluster: 0.12, bench: 0.35, bin: 0.25, bollard: 0.1 },
	...{ hydrant: 0.15, postbox: 0.3, info: 0.15, column: 0.6, signU: 0.1, signS: 0.1, signH: 0.1 },
	...{ shelter: 0.7, signal: 0.1, signalArm: 0.12, table: 0.35, chair: 0.2, parasol: 0.05 },
	...{ beerset: 0.5, counter: 0.8, tub: 0.35 }
};
const standing = once(() => town().things.filter((t) => SOLID[t.kind] && t.y < 1));

const DRIVEN: readonly (Surface | null)[] = ['asphalt', 'tram', 'rail', 'cycle'];
/** A tree's trunk at breast height, in metres from its middle. */
const trunk = (tall: number) => tall * 0.013 + 0.05;

export type Places = { wall: Fault[]; road: Fault[]; water: Fault[]; each: Fault[] };

function placed(list: readonly { x: number; z: number; what: string; r: number }[]): Places {
	const out: Places = { wall: [], road: [], water: [], each: [] };
	const decks = lay(land());
	for (const { x, z, what, r } of list) {
		const { deep, house } = deepIn(x, z);
		if (deep > 0.05) out.wall.push({ x, z, much: deep + r, what: `${what} in house ${house}` });
		const here = surfaceAt(x, z);
		if (DRIVEN.includes(here)) out.road.push({ x, z, much: r, what: `${what} on ${nameAt(x, z)}` });
		if (here === 'water' && !deckAt(decks, x, z)) out.water.push({ x, z, much: r, what });
	}
	return out;
}

export const treesPlaced = (): Places =>
	placed(trees().map((t) => ({ ...t, what: t.kind, r: trunk(t.tall) })));
export const shrubsPlaced = (): Places =>
	placed(shrubs().map((t) => ({ ...t, what: 'shrub', r: 0.2 })));

/** Furniture where it must not be, and pieces that stand inside each other or in a tree. */
export function furniturePlaced(): Places {
	const all = standing().map((t) => ({
		x: t.x,
		z: t.z,
		what: t.kind as string,
		r: SOLID[t.kind]!
	}));
	const out = placed(all);
	const grid = new Grid<(typeof all)[number]>(4);
	for (const t of trees()) grid.put({ x: t.x, z: t.z, what: `tree`, r: trunk(t.tall) }, t.x, t.z);
	for (const t of all) {
		for (const o of grid.near(t.x, t.z, 2)) {
			const over = t.r + o.r - Math.hypot(o.x - t.x, o.z - t.z);
			if (over > 0.05)
				out.each.push({ x: t.x, z: t.z, much: over, what: `${t.what} in ${o.what}` });
		}
		grid.put(t, t.x, t.z);
	}
	return out;
}

/** Metres between a thing's foot and the ground one stands on there: a bridge or a hill counts. */
export function feet(
	list: readonly { x: number; z: number; what: string }[],
	used: (x: number, z: number) => number,
	real: (x: number, z: number) => number
): Fault[] {
	return list.flatMap(({ x, z, what }) => {
		const off = used(x, z) - real(x, z);
		return Math.abs(off) > 0.15
			? [{ x, z, much: Math.abs(off), what: `${what} ${off > 0 ? 'over' : 'under'}` }]
			: [];
	});
}
export const furniture = (): readonly Thing[] => town().things;

const SOFT: readonly (Surface | null)[] = ['grass', 'wood'];
/** Beds and hedges need earth: a lawn or a wood in the map, or paving they are a hole in. */
export function bedsPlaced(): Fault[] {
	const out: Fault[] = [];
	for (const plot of readPlots(baked().props.arrays)) {
		let [bad, all] = [0, 0];
		let spot = plot.rings[0]![0]!;
		for (const [x, z] of plot.rings[0]!) {
			all++;
			const here = surfaceAt(x, z);
			if (
				(!DRIVEN.includes(here) && here !== 'water') ||
				beside(x, z, 0.4, (s) => SOFT.includes(s))
			)
				continue;
			bad++;
			spot = [x, z];
		}
		if (bad / all > 0.2) out.push({ x: spot[0], z: spot[1], much: bad / all, what: plot.kind });
	}
	return out;
}
