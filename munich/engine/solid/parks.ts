// The bodies of the English Garden's places and of the lake: tables with their benches, huts, the
// carousel, benches, bins and lamps, each from the plan it is drawn from.
import { bareOf } from '../riverside/decks';
import { hillAt } from '../riverside/hill';
import { BENCHES, BINS, groundAt, LAMPS } from '../lake/place';
import { inLake, treesHere } from '../lake/seam';
import { bicycles } from '../lake/seehaus/bikes';
import { seehausBodies } from '../lake/seehaus/bodies';
import { floorAt } from '../lake/seehaus/floor';
import { half, TABLE, TABLES } from '../lake/seehaus/plan';
import { boleOf } from '../lake/shore/willow';
import type { Ground } from '../part';
import { tablesAt, trunksOf } from '../places/garden/plan';
import { pierPosts } from '../play/boats/model/hire';
import { CAROUSEL, HUTS } from '../places/site';
import { type Body, box, post } from '../body';
import { bodyOfThing } from './street';

/** Half as deep as a table with a bench on either side. */
const DEEP = TABLE.bench + 0.125;
/** A beer table and its benches as one. */
export const tableAt = ({ x, z, turn }: { x: number; z: number; turn: number }, y: number): Body =>
	box('table', [x, y, z], [TABLE.long / 2, DEEP, TABLE.high], turn);

/** The beer garden round the Chinese Tower; the tower's posts are a room's (places/floors.ts). */
export function garden({ baked, height }: Ground): Body[] {
	const land = bareOf(height);
	const on = (x: number, z: number) => land(x, z) + hillAt(x, z);
	const trees = baked?.props ? trunksOf(baked.props.arrays) : [];
	return [
		...tablesAt(trees).map((t) => tableAt(t, on(t.x, t.z))),
		...HUTS.map(({ x, z, long, deep, turn, eaves }) =>
			box('hut', [x, on(x, z), z], [long, deep, eaves], turn)
		),
		post('carousel', CAROUSEL.x, on(CAROUSEL.x, CAROUSEL.z), CAROUSEL.z, CAROUSEL.r, 4.5)
	];
}

/** What stands at the Kleinhesseloher See and before the Seehaus; nothing in a city without the
 * lake, whose land there is not the lake's own. */
export function lakeside({ height }: Ground): Body[] {
	const { x: ax, z: az } = BENCHES[0]!;
	if (Math.abs(height(ax, az) - groundAt(ax, az)) > 0.02) return [];
	return [
		...BENCHES.filter(({ x, z }) => inLake(x, z)).map(({ x, z, turn }) =>
			box('bench', [x, groundAt(x, z), z], [0.95, 0.3, 0.92], turn)
		),
		...BINS.filter(([x, z]) => inLake(x, z)).map(([x, z]) =>
			post('bin', x, groundAt(x, z), z, 0.2, 0.87)
		),
		...LAMPS.filter(([x, z]) => inLake(x, z)).map(([x, z]) =>
			post('lamp', x, groundAt(x, z), z, 0.085, 4.1)
		),
		...TABLES.map((t) =>
			box('table', [t.x, groundAt(t.x, t.z), t.z], [half(t), DEEP, TABLE.high], t.turn)
		),
		...seehausBodies(),
		...pierPosts(),
		...bicycles().flatMap((bike) => bodyOfThing(bike, floorAt(bike.x, bike.z) + bike.y)),
		...treesHere().map((tree) => {
			const { x, z, tall } = tree;
			return post('trunk', x, groundAt(x, z), z, boleOf(tree), Math.max(tall * 0.22, 1.5));
		})
	];
}
