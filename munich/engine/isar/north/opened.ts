// How the walk comes into the city. The city asks one height for everything that stands in it, and
// it asks before the map is here; so that height is handed out at once and learns the walk's land
// as soon as the map is read. Whoever holds the height finds the walk behind it.
import type { MeshStandardMaterial } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Outline } from '../../../city/outlines';
import type { Arrays } from '../../../city/pack';
import type { Shade } from '../../meadow/city';
import type { GreenAt } from '../../meadow/contract';
import { bareOf } from '../../riverside/decks';
import { missing, planted } from './forest';
import { bladesOn, walkGreen, woodOf } from './green';
import { Grid } from './grid';
import { Land } from './land';
import { atWalk } from './plan';
import { River, type RiverFile } from './river';
import { standing } from './stand/replaced';
import { Trunks, waysOf } from './ways';

export type Walk = {
	land: Land;
	/** How deep in a wood a place lies, 0 to 1. */
	wood: (x: number, z: number) => number;
	green: GreenAt;
	trees: readonly Shade[];
	trunks: Trunks;
	/** The city's grass for a material of the walk; handed over by whoever sows it. */
	sown?: <M extends MeshStandardMaterial>(material: M, own?: string) => M;
};
type Map_ = {
	ground: { arrays: Arrays };
	streets: { meta: unknown; arrays: Arrays };
	props: { arrays: Arrays };
	water?: RiverFile;
};

type State = { plain: HeightAt; walk?: Walk };
const known = new WeakMap<HeightAt, State>();

/** The city's height, with the walk's land in it as soon as `openWalk` has read the map. */
export function walked(plain: HeightAt): HeightAt {
	const state: State = { plain };
	const at: HeightAt = (x, z) =>
		state.walk && atWalk(x, z, -4) ? state.walk.land.at(x, z) : plain(x, z);
	known.set(at, state);
	return at;
}

/** Reads the map for the walk and adds the trees it lacks there; in pieces, since a picture may be running already. */
export function* openWalk(
	height: HeightAt,
	{ ground, streets, props, water }: Map_,
	houses: readonly Outline[],
	trees: Shade[]
): Generator<void, void> {
	const state = known.get(bareOf(height));
	if (!state) return;
	const gone = standing(houses);
	const near = houses.filter(
		({ i, ring }) => !gone.has(i) && ring.some(([x, z]) => atWalk(x, z, -20))
	);
	const grid = yield* Grid.of(
		ground.arrays,
		near.map(({ ring }) => ring),
		water && new River(water)
	);
	yield;
	const ways = waysOf(streets, grid, new Trunks(trees));
	yield;
	const land = yield* Land.of(state.plain, grid, ways);
	// Whoever draws trees reads the map after this, and whoever asks for shade has the same list.
	const more = yield* missing(land, trees);
	props.arrays = planted(props.arrays, more);
	trees.push(...more);
	const trunks = new Trunks(trees);
	yield;
	const wood = woodOf(trees);
	state.walk = { land, wood, green: walkGreen(land, wood, trees), trees, trunks };
}

export const walkOf = (height: HeightAt): Walk | undefined => known.get(bareOf(height))?.walk;

/** Hands the walk the city's grass, so that its own ground can carry it. */
export function sow(height: HeightAt, sown: NonNullable<Walk['sown']>): void {
	const walk = walkOf(height);
	if (walk) walk.sown = sown;
}

/** What grows in the city, with the walk's own answer where the walk is. */
export function greenWith(height: HeightAt, city: GreenAt): GreenAt {
	const walk = walkOf(height);
	return walk ? (x, z, out) => (atWalk(x, z) ? walk.green(x, z, out) : city(x, z, out)) : city;
}

/** What blades stand on: the walk draws its own land, so there nothing of the map's is added. */
export function landWith(height: HeightAt, city: HeightAt): HeightAt {
	const walk = walkOf(height);
	if (!walk) return city;
	const own = bladesOn(walk.land);
	return (x, z) => (atWalk(x, z) ? own(x, z) : city(x, z));
}
