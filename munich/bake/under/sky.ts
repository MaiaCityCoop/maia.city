// The sky over the stairs. The rooms' baker knows daylight only through upright windows and doors;
// a hole in the pavement looks straight up, and through a door at its end the steps got a tenth of
// what falls on them. So the points in and around a stairwell count the sky ray by ray.
import type { V3 } from '../../engine/rooms/contract';
import type { Baked } from '../../engine/rooms/store';
import { type Opening, through } from '../../engine/under/stations/opening';
import { around, chance } from '../rooms/dice';
import type { Grid } from '../rooms/points';
import type { Tree } from '../rooms/tree';

const RAYS = 320;
/** Metres round a stairwell's foot and top within which its sky is looked for. */
const REACH = 16;
/** Share of what the door had sent that is kept as the light walls and steps throw at each other. */
const AGAIN = 0.4;

const near = (o: Opening, [x, , z]: V3): boolean => {
	const [dx, dz] = [x - o.foot[0], z - o.foot[1]];
	const t = Math.min(Math.max(dx * o.up[0] + dz * o.up[1], 0), o.run);
	return Math.hypot(dx - o.up[0] * t, dz - o.up[1] * t) < REACH;
};

/** Adds the sky seen from every point; `place` says where a point of the grid stands. */
export function skylight(
	{ size }: Grid,
	place: (i: number) => V3,
	{ mean, lean }: Baked,
	openings: readonly Opening[],
	tree: Tree
): void {
	const way = new Float64Array(3);
	const [w, h, d] = size;
	const kept = new Map<string, readonly number[]>();
	for (let i = 0; i < w * h * d; i++) {
		const p = place(i);
		const own = openings.filter((o) => near(o, p));
		if (!own.length) continue;
		// Points lifted onto the steps stand on one spot, floor over floor.
		const key = p.map((v) => v.toFixed(2)).join();
		let seen = kept.get(key);
		if (!seen) kept.set(key, (seen = look(p, own, tree, chance(i), way)));
		const [much, x, y, z] = seen as [number, number, number, number];
		if (!much) continue;
		const old = mean[i * 3 + 1]!;
		const all = Math.max(much + old * AGAIN, old);
		const share = much / all;
		[x, y, z].forEach((v, c) => {
			lean[i * 3 + c] = (v / much) * share + lean[i * 3 + c]! * (1 - share);
			mean[i * 3 + c] = all;
		});
	}
}

/** Share of all directions in which the open sky lies, and the sum of those directions. */
function look(p: V3, own: readonly Opening[], tree: Tree, spin: number, way: Float64Array) {
	const sum = [0, 0, 0, 0];
	for (let k = 0; k < RAYS; k++) {
		around(k, RAYS, spin, way);
		const to: V3 = [way[0]!, way[1]!, way[2]!];
		const o = own.find((one) => through(one, p, to));
		if (!o || tree.blocked(...p, ...to, Math.max(o.high - 0.02 - p[1], 0.1) / to[1])) continue;
		sum[0]! += 1;
		for (let c = 0; c < 3; c++) sum[c + 1]! += to[c]!;
	}
	return sum.map((v) => v / RAYS);
}
