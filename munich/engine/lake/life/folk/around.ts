// The way round the lake as its people walk it: the map's paths, led past the trunks, benches,
// bins, lamps, tables and bicycles that stand beside them.
import { BENCHES, BINS, LAMPS, PATHS } from '../../place';
import { treesHere } from '../../seam';
import { bicycles } from '../../seehaus/bikes';
import { TABLES } from '../../seehaus/plan';
import { boleOf } from '../../shore/willow';
import { pause } from '../../../render/queue';
import { clearOf, Posts } from './clear';
import { roundOf, smoothRound } from './round';

/** Corners of the way round the lake; between them the shortest mapped way counts. */
const CORNERS = [
	[1391, -2473],
	[1516, -2142],
	[1563, -2093],
	[1683, -2446],
	[1686, -2609],
	[1654, -2728],
	[1554, -2714]
] as const;
/** Radii of what is not round, as wide as it is long. */
const [BENCH, BIKE, TABLE] = [0.7, 0.8, 1.2] as const;

export function* roundTheLake(): Generator<void, (readonly [number, number])[]> {
	const posts = new Posts();
	for (const { x, z } of BENCHES) posts.add(x, z, BENCH);
	for (const { x, z } of bicycles()) posts.add(x, z, BIKE);
	for (const { x, z } of TABLES) posts.add(x, z, TABLE);
	for (const [x, z] of BINS) posts.add(x, z, 0.2);
	for (const [x, z] of LAMPS) posts.add(x, z, 0.1);
	for (const tree of treesHere()) posts.add(tree.x, tree.z, boleOf(tree));
	yield;
	const round = yield* pause(roundOf(PATHS, CORNERS));
	return clearOf(yield* pause(smoothRound(round, 0.8)), posts.near);
}
