// What the southern walk is laid by: its ground, its paths and where everything lies. All its pieces
// ask for the same, but a small city has them come and go one by one (sites.ts): so it is worked out
// once, and forgotten with the river.
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import type { Kit } from '../parts';
import { bridged, onDeck } from '../riverside/decks';
import { Floor } from './floor';
import { type Camp, camping, furnishing, type Site } from './lawn/plan';
import { railing } from './lawn/rails';
import { walling } from './lawn/wall';
import type { Shore } from './shore';
import type { Thing } from './things';
import { trunksOf } from './trunks';
import { Near, reading } from './ways';

export type Laid = {
	site: Site;
	camps: Camp[];
	things: Thing[];
	/** The ground, and over the river the bridges. */
	ground: HeightAt;
	/** The city's trees as they stand beside the paths. */
	trees: Arrays;
};

/** Works it out, a few milliseconds at every step. */
export function* laying(
	{ baked, height }: Pick<Kit, 'baked' | 'height'>,
	shore: Shore
): Generator<void, Laid> {
	const { ground: beside = baked.ground.arrays } = shore;
	// Nobody else asks the map for it, and it is dozens of tiles.
	shore.ground = undefined;
	const making = Floor.of(beside, height);
	let step = making.next();
	for (; !step.done; step = making.next()) yield;
	const floor = step.value;
	floor.sheet = shore.sheet;
	yield;
	const ways = yield* reading(baked.streets);
	yield;
	const near = new Near(ways);
	yield;
	const trees = baked.props.arrays;
	const site: Site = { floor, rims: shore.rims, near, ways, trunk: trunksOf(trees) };
	yield;
	const camps = yield* camping(site);
	const lying = yield* furnishing(site, camps);
	yield;
	lying.push(...(yield* railing(site)));
	yield;
	const things = [...lying, ...(yield* walling(site, lying))];
	yield;
	const over = bridged(height);
	const ground: HeightAt = (x, z) => (onDeck(x, z) ? over(x, z) : floor.at(x, z));
	return { site, camps, things, ground, trees };
}

/** Kept with the river it lies beside: a small city lets go of both when nobody is near any more
 * (stream/water/walk.ts), and has the map's ground there only once. */
const kept = new WeakMap<Shore, Laid>();
/** The same for every piece of a walk that comes in several. */
export function* borrowed(kit: Kit, shore: Shore): Generator<void, Laid> {
	const known = kept.get(shore);
	if (known) return known;
	shore.laid = true;
	const laid = yield* laying(kit, shore);
	kept.set(shore, laid);
	return laid;
}
