// Everything of the gorge that needs neither page nor graphics card: the wood, the bridge and the
// walls, the earth and every spray of leaves, as lists of numbers. A computer grows it while the city
// is built, a small one beside its page, piece by piece (engine/eisbach/grower.ts).
import { ZERO } from '../plan';
import { bridge } from './bridge';
import { Canopy } from './canopy';
import { mix, smooth, type V3 } from './dice';
import { earthShape } from './earth';
import { type Card, Cards } from './leaves';
import { lowPlants } from './low';
import type { Shape } from './shape';
import { Solid } from './solid';
import { thicket } from './thicket';
import { things } from './things';
import { bigTrees } from './trees';
import { Tubes } from './tubes';
import { walls } from './walls';

export type Grown = {
	cards: { list: Card[] };
	canopy: Canopy;
	wood: Shape;
	solid: Shape;
	earth: Shape;
};
/** So many cards ask for their light in one go. */
const ASK = 1500;

/** `lid` are the city's heights over the vault (bridge.ts); without them the place stands alone. */
export function* growing(lid: readonly number[] | null): Generator<void, Grown> {
	const alone = !lid;
	const [tubes, cards, canopy, solid] = [new Tubes(), new Cards(), new Canopy(), new Solid()];
	const wood = { tubes, cards, canopy, stems: [] };
	bigTrees(wood, alone);
	yield;
	thicket(wood, alone);
	yield;
	lowPlants(wood);
	yield;
	bridge(solid, lid);
	walls(solid);
	things(solid);
	yield;
	const light = (at: V3, normal: V3) => canopy.light(at, normal);
	for (const [i, c] of cards.list.entries()) {
		// Behind the queue the wall, the bridge and the oldest crowns stand close: there it is dark.
		const corner =
			c.at[0] > 917 && c.at[1] < ZERO + 8 ? mix(0.27, 1, smooth(-685, -694, c.at[2])) : 1;
		c.light = canopy.light(c.at) * (c.dim ?? corner);
		if (i % ASK === ASK - 1) yield;
	}
	cards.list.sort((a, b) => a.rank - b.rank);
	yield;
	const round = tubes.shape(light);
	yield;
	const built = solid.shape(light);
	yield;
	return { cards, canopy, wood: round, solid: built, earth: earthShape(light, alone) };
}
