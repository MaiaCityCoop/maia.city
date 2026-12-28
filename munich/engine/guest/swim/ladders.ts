// Ways out where the river runs between walls: a ladder of steel rungs every few dozen metres, as in
// the canals of the city. Places are found along the outline of the baked water, wherever a wall is
// too high to climb and somebody can stand behind it.
import { inBox, WORLD } from '../../../city/geo';
import type { Space } from '../../move/space';
import { GIRTH, TALL } from '../../move/walk';
import { inLake } from '../../lake/seam';
import { waterAt } from '../../water/surface';
import type { Bed } from './bed';
import type { Rope } from './weirs';

export type Ladder = {
	/** Where it hangs on the wall, and the way from the wall into the river. */
	x: number;
	z: number;
	outX: number;
	outZ: number;
	/** The water, the bed below it and the ground behind the wall. */
	level: number;
	foot: number;
	top: number;
	/** Metres behind the wall's face where one stands up there: some walls carry a parapet. */
	back: number;
};

/** Metres of wall or bank over the water that one gets up without a ladder: so a brook in the park
 * needs none. */
export const LOW = 1.45;
/** Metres between two ladders on the same wall. */
const EVERY = 26;
/** The highest wall that gets one: the quays of the Kleine Isar are nearly that high. */
const HIGHEST = 9.6;
/** Metres within which the water begins beside its outline on the map. */
const EDGE = [0, 0.7, 1.4, 2.1] as const;

const inside = (x: number, z: number) => inBox(x, z, WORLD) && !inLake(x, z);

const wet = (x: number, z: number) => waterAt(x, z, 0);

/** Where a ladder can hang at a place of the outline, or null. */
function hangs(bed: Bed, space: Space, x0: number, z0: number, nx: number, nz: number) {
	for (const side of [1, -1]) {
		const [outX, outZ] = [nx * side, nz * side];
		const off = EDGE.find(
			(d) => (wet(x0 + outX * (d + 0.7), z0 + outZ * (d + 0.7))?.depth ?? 0) >= 0.2
		);
		if (off === undefined) continue;
		const [x, z] = [x0 + outX * off, z0 + outZ * off];
		const { level, depth } = wet(x + outX * 0.7, z + outZ * 0.7)!;
		for (const back of BEHIND) {
			const [bx, bz] = [x - outX * back, z - outZ * back];
			if (bed.mine(bx, bz)) return null;
			const top = bed.over(bx, bz);
			if (top - level < LOW || top - level > HIGHEST) return null;
			if (space.free(bx, top, bz, GIRTH, TALL))
				return { x, z, outX, outZ, level, foot: level - depth, top, back };
		}
		return null;
	}
	return null;
}

/** Metres behind a wall's face in which somebody is looked for room to stand. */
const BEHIND = [0.75, 1.15, 1.6] as const;
/** Metres from the end of a rope in which its ladder hangs. */
const BY_ROPE = 9;

export function laddersOf(bed: Bed, space: Space, ropes: readonly Rope[]): Ladder[] {
	const out: Ladder[] = [];
	/** The best place for a ladder at each end of each rope. */
	const ends = ropes.flatMap(({ a, b, up }) =>
		[a, b].map(([x, z]) => ({
			x: x + up[0],
			z: z + up[1],
			far: BY_ROPE,
			found: null as Ladder | null
		}))
	);
	const { ringSizes, ringPoints } = bed.sheet!.arrays as Record<string, ArrayLike<number>>;
	const known = (x: number, z: number) => bed.sheet!.holds(x, z);
	let first = 0;
	for (let r = 0; r < ringSizes!.length; r++) {
		const size = ringSizes![r]!;
		let since: number = EVERY;
		for (let i = 0; i < size; i++) {
			const [a, b] = [(first + i) * 2, (first + ((i + 1) % size)) * 2];
			const [ax, az] = [ringPoints![a]! / 100, ringPoints![a + 1]! / 100];
			const [dx, dz] = [ringPoints![b]! / 100 - ax, ringPoints![b + 1]! / 100 - az];
			const long = Math.hypot(dx, dz);
			// Where the river comes tile by tile, most of its banks are far from any known water.
			if (!known(ax, az) && !known(ax + dx, az + dz)) {
				since += long;
				continue;
			}
			// Always at the same places, however the outline is cut into pieces.
			for (let d = Math.min(long, 1) / 2; d < long; d += 1.5, since += Math.min(1.5, long)) {
				const [x, z] = [ax + (dx * d) / long, az + (dz * d) / long];
				if (!inside(x, z)) continue;
				const end = ends.find((e) => Math.hypot(e.x - x, e.z - z) < e.far);
				if (since < EVERY && !end) continue;
				const found = hangs(bed, space, x, z, -dz / long, dx / long);
				if (!found) continue;
				if (end) {
					end.far = Math.hypot(end.x - x, end.z - z);
					end.found = found;
					continue;
				}
				out.push(found);
				since = 0;
			}
		}
		first += size;
	}
	return [...out, ...ends.flatMap((e) => e.found ?? [])];
}
