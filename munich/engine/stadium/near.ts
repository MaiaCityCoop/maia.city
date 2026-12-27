// The places of the stands round a spot, found from its row and number and not in a list of all
// sixteen thousand: somebody walks up the stairs, and in every step it is asked who sits there.
import { locate, run } from './plan/edge';
import { BACK, type Place, place } from './plan/places';
import { dOf } from './plan/rows';
import { STANDS } from './plan/stands';
import { rowOf } from './plan/walk';

/** Every place within `reach` metres of a spot, in the stadium's metres, written into `out`. */
export function placesNear(x: number, z: number, reach: number, out: Place[] = []): Place[] {
	out.length = 0;
	for (const stand of STANDS) {
		const on = locate(stand.edge, x, z, 30);
		if (!on) continue;
		const { row } = rowOf(stand, on.d);
		const deep = Math.ceil(reach / stand.tread) + 1;
		const wide = Math.ceil(reach / stand.space) + 1;
		for (let r = Math.max(row - deep, 0); r <= Math.min(row + deep, stand.rows - 1); r++) {
			const mid = Math.round(run(stand.edge, on.s, dOf(stand, r) + BACK[stand.kind]) / stand.space);
			for (let n = Math.max(mid - wide, 0); n <= mid + wide; n++) {
				const p = place(stand, r, n);
				if (p && Math.hypot(p.x - x, p.z - z) <= reach) out.push(p);
			}
		}
	}
	return out;
}
