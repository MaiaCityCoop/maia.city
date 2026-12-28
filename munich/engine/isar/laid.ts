// What the southern walk is laid by: its ground, its paths and where everything lies. All its pieces
// ask for the same, but a small city has them come and go one by one (sites.ts): so it is worked out
// once, and forgotten when the last of them has gone.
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
	const making = Floor.of(shore.ground ?? baked.ground.arrays, height);
	let step = making.next();
	for (; !step.done; step = making.next()) yield;
	const floor = step.value;
	floor.sheet = shore.sheet;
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

let known: { laid: Laid; shore: Shore; users: number } | undefined;
/** The same for one piece of several: whoever is done with it says so. */
export function* borrowed(kit: Kit, shore: Shore): Generator<void, Laid> {
	known ??= { laid: yield* laying(kit, shore), shore, users: 0 };
	// The river is not told to anybody a second time as long as this stands (stream/water/walk.ts).
	shore.laid = true;
	known.users++;
	return known.laid;
}
export function returned(): void {
	if (!known || --known.users) return;
	known.shore.laid = false;
	known = undefined;
}
