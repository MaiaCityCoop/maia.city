// Where the stadium meets the city: the level ground it stands on, what of the map's own things
// makes room, and how a walker gets about in it.
//
//   this.height = stadiumLand(height)     everybody who asks the city for its height
//   bodiesAtStadium(outlines)             the map's plain boxes of the stands, for engine/opening.ts
//   atStadium(x, z)                       no tree, lawn, lamp or parked car of the map in here
//   clearOfStadium(props)                 the map without the trees and lamps that stood in here
//   part.indoors                          steps, seats, gangways and walls (engine/move/space.ts)
import { cleared } from '../../city/clear';
import type { HeightAt } from '../../city/height';
import type { Outline } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import type { Indoors } from '../move/space';
import { beyond } from './build/outline';
import { free } from './build/solid';
import { locate } from './plan/edge';
import { CENTRE, LAND, LEVEL, toStadium } from './plan/frame';
import { deepAt, holeAt, mouthTop } from './plan/rows';
import { STANDS } from './plan/stands';
import { ROOFS } from './plan/things';
import { floor, FOOT, rowOf, standFloor } from './plan/walk';
import { onTurf, turf } from './throng';

const ease = (t: number) => {
	const f = Math.min(Math.max(t, 0), 1);
	return f * f * (3 - 2 * f);
};
/** Metres beyond the stadium's own ground that stay level, metres in which the land is itself again,
 * and how far from the middle none of this matters any more. */
const [LEDGE, BEND, REACH] = [1, 19, 190];

/** Metres beyond the rim of the high bank, negative on the plateau. */
function overRim(x: number, z: number): number {
	const { rim } = LAND;
	let far = Infinity;
	let side = -1;
	for (let i = 1; i < rim.length; i++) {
		const [a, b] = [rim[i - 1]!, rim[i]!];
		const [ex, ez] = [b[0]! - a[0]!, b[1]! - a[1]!];
		const t = Math.min(Math.max(((x - a[0]!) * ex + (z - a[1]!) * ez) / (ex * ex + ez * ez), 0), 1);
		const d = Math.hypot(x - a[0]! - ex * t, z - a[1]! - ez * t);
		if (d >= far) continue;
		far = d;
		side = (x - a[0]!) * ez - (z - a[1]!) * ex < 0 ? 1 : -1;
	}
	return far * side;
}

/**
 * The city's height with the level stadium in it. The high bank behind the west curve is the map's
 * own (bake/terrain.ts): here the land is only made level under the stadium and led back to itself.
 */
export function stadiumLand(height: HeightAt): HeightAt {
	return (x, z) => {
		// Most of the city is far away and must not pay for this.
		if (Math.abs(x - CENTRE[0]) > REACH || Math.abs(z - CENTRE[1]) > REACH) return height(x, z);
		const off = beyond(...toStadium(x, z)) - LEDGE;
		if (off <= 0) return LEVEL;
		if (off >= BEND) return height(x, z);
		return LEVEL + (height(x, z) - LEVEL) * ease(off / BEND);
	};
}

/** Whether a place of the city lies inside the stadium's walls, `more` metres added. */
export function atStadium(x: number, z: number, more = 0): boolean {
	if (Math.abs(x - CENTRE[0]) > REACH || Math.abs(z - CENTRE[1]) > REACH) return false;
	const [a, b] = toStadium(x, z);
	const west = overRim(a, b) < more && a > -99 - more;
	return west && a < 84 + more && b > -70 - more && b < 63 + more;
}

/** The map's trees, bushes and street furniture without those that stood where the stadium is. */
export const clearOfStadium = (arrays: Arrays): Arrays =>
	cleared(arrays, (x, z) => atStadium(x, z));

/** The map's own bodies of the stands and roofs: whatever has its middle in here. */
export const bodiesAtStadium = (list: readonly Outline[]): Set<number> =>
	new Set(
		list
			.filter(({ ring }) => {
				const sum = ring.reduce((m, p) => [m[0] + p[0], m[1] + p[1]] as [number, number], [
					0, 0
				] as [number, number]);
				return atStadium(sum[0] / ring.length, sum[1] / ring.length, 2);
			})
			.map((o) => o.i)
	);

/** The underside of what is overhead: a roof, or the steps over the concourse of the curve. */
function overhead(x: number, z: number, y: number): number | null {
	for (const { stand: name, from, to, front, back, low } of ROOFS) {
		const on = locate(STANDS.find((s) => s.name === name)!.edge, x, z, 30);
		if (!on || on.s < from || on.s > to || on.d < front || on.d > back) continue;
		const under = low.front + ((low.back - low.front) * (on.d - front)) / (back - front);
		if (y < under) return under;
	}
	for (const stand of STANDS) {
		if (!stand.mouths) continue;
		const on = locate(stand.edge, x, z, 30);
		if (!on || on.d < mouthTop(stand).d || on.d > deepAt(stand, on.s)) continue;
		if (holeAt(stand, on.s, rowOf(stand, on.d).row)) continue;
		const under = standFloor(stand, on.s, on.d) - 0.3;
		if (y < under - 1.7) return under;
	}
	return null;
}

/** Floors and walls for a walker, in the city's metres. */
export const stadiumRooms: Indoors = {
	floor(x, y, z) {
		if (!atStadium(x, z, 6)) return null;
		const [a, b] = toStadium(x, z);
		// Here the asker has added the step already; the plan would add its own.
		const h = floor(a, b, y - LEVEL - FOOT);
		return h === null ? null : h + LEVEL;
	},
	free(x, y, z) {
		if (!atStadium(x, z, 6)) return null;
		const [a, b] = toStadium(x, z);
		const h = y - LEVEL;
		// While they play nobody walks in among them; whoever was there before may leave.
		if (turf.shut && !turf.inside && onTurf(a, h, b)) return false;
		if (!free(a, h, b)) return false;
		// Beyond the stadium's own floors the houses and lamps of the street have their say.
		return floor(a, b, h) === null ? null : true;
	},
	/** The sky is open over the grass and the curves: rain falls there, and one may look down on it. */
	ceiling(x, y, z) {
		if (!atStadium(x, z, 6)) return null;
		const [a, b] = toStadium(x, z);
		const under = overhead(a, b, y - LEVEL);
		return under === null ? null : under + LEVEL;
	}
};
