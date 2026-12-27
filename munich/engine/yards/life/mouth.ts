// Where one is put down who asks to be taken to a back yard: on the pavement before the gateway,
// looking in. The way through it is one's own to walk.
import { bakedIn, type Outline } from '../../../city/outlines';
import type { HeightAt } from '../../../city/height';
import { placeIn, type WayIn, waysIn } from '../plan';

type Spot = { x: number; y: number; z: number; yaw: number };
type At = { x: number; z: number };

/** Metres before the mouth, the best first, and how near a yard would be no journey at all. */
const BEFORE = [2.6, 2, 3.2, 1.4] as const;
const NEARER = 15;

const known = new WeakMap<readonly Outline[], WayIn[]>();
/** The ways that lead in from a street, for whoever knows the city's walls only. */
export function fromStreet(list: readonly Outline[], height: HeightAt): WayIn[] {
	let ways = known.get(list);
	if (!ways) {
		const arrays = bakedIn(list);
		ways = arrays ? waysIn(arrays, height).filter((w) => w.depth === 1) : [];
		known.set(list, ways);
	}
	return ways;
}

/** The nearest gateway before which one can stand; `stand` gives the place, or null. */
export function beforeYard(
	ways: readonly WayIn[],
	from: At,
	stand: (x: number, z: number, yaw: number) => Spot | null
): Spot | null {
	const far = ({ from: [x, z] }: WayIn) => Math.hypot(x - from.x, z - from.z);
	const near = ways.filter((w) => far(w) > NEARER).sort((a, b) => far(a) - far(b));
	for (const way of near)
		for (const off of BEFORE) {
			const [x, z] = placeIn(way, -off, 0);
			const spot = stand(x, z, Math.atan2(way.dir[0], -way.dir[1]));
			if (spot) return spot;
		}
	return null;
}
