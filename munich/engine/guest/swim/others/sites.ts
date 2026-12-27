// Where others bathe on a warm day: along the wide gravel reaches where Munich really swims, never
// in the walled river in town, at a weir, or in the streams where it is forbidden. Places come from
// the water itself, by chance that is the same on every visit.
import { chanceAt } from '../../../people/random';
import { inLake } from '../../../lake/seam';
import { onDeck } from '../../../riverside/decks';
import { still, waterAt } from '../../../water/surface';
import type { Waters } from '../waters';
import { besideRope } from '../weirs';

/** The reach along the walls and weirs, where bathing is forbidden: nobody is seen there. */
const TOWN = { south: 1130, north: -380 } as const;
/** Metres of one square of the river that may hold a bather, and seconds one drift lasts. */
export const SQUARE = 22;
const LASTS = 95;
const EACH = 1;

export type Site = {
	kind: 'wades' | 'stands' | 'drifts' | 'swims';
	x: number;
	z: number;
	turn: number;
	seed: number;
	/** The way down the river, a place every second. */
	path: Float32Array | null;
};
const here = still();

const allowed = (z: number): boolean => z > TOWN.south || z < TOWN.north;

/** A bather whose place lies in this square of the map, or null. */
export function siteIn(waters: Waters, column: number, row: number): Site | null {
	const [u, v] = [column * SQUARE, row * SQUARE];
	const luck = chanceAt(u, v, 21);
	if (luck > 0.42 || !allowed(v)) return null;
	const [x, z] = [u + chanceAt(u, v, 22) * SQUARE, v + chanceAt(u, v, 23) * SQUARE];
	const { sheet } = waters.bed;
	if (inLake(x, z) || !sheet?.read(x, z) || sheet.here.swing < 0.6) return null;
	const w = waterAt(x, z, 0, here);
	if (!w || onDeck(x, z, 3) || !waters.open(x, z)) return null;
	if (waters.ropes.some((r) => near(besideRope(r, x, z), r.long))) return null;
	const run = Math.hypot(w.flowX, w.flowZ);
	const seed = Math.floor(chanceAt(u, v, 24) * 1e6);
	const turn = Math.atan2(w.flowX, -w.flowZ) + (chanceAt(u, v, 25) - 0.5) * 4;
	if (w.depth > 0.78) {
		const path = drift(waters, x, z);
		if (!path) return null;
		return { kind: luck < 0.24 ? 'drifts' : 'swims', x, z, turn, seed, path };
	}
	if (w.depth * run > 0.75 || w.depth < 0.08) return null;
	return { kind: w.depth > 0.4 ? 'wades' : 'stands', x, z, turn, seed, path: null };
}

const near = ([along, above]: [number, number], long: number) =>
	Math.abs(above) < 70 && along > -30 && along < long + 30;

/** Where the river takes somebody in a minute and a half; null if it soon leaves them on gravel. */
function drift(waters: Waters, x: number, z: number): Float32Array | null {
	const path = new Float32Array((LASTS + 1) * 2);
	let [px, pz] = [x, z];
	for (let i = 0; i <= LASTS; i++) {
		path[i * 2] = px;
		path[i * 2 + 1] = pz;
		for (let k = 0; k < 4; k++) {
			const w = waterAt(px, pz, 0, here);
			if (!w || w.depth < 0.5) return i > 25 ? path.slice(0, i * 2) : null;
			px += w.flowX * 0.25 * EACH;
			pz += w.flowZ * 0.25 * EACH;
			if (!waters.open(px, pz) || !allowed(pz)) return i > 25 ? path.slice(0, i * 2) : null;
		}
	}
	return path;
}

/** Where somebody is at a time, and which way the river carries them. */
export function driftAt(
	{ path, seed }: Site,
	time: number,
	out: { x: number; z: number; yaw: number; share: number }
): void {
	const n = path!.length / 2 - 1;
	const t = (((time + (seed % 997)) % n) + n) % n;
	const i = Math.min(Math.floor(t), n - 1);
	const k = t - i;
	const [ax, az, bx, bz] = path!.subarray(i * 2, i * 2 + 4);
	out.x = ax! + (bx! - ax!) * k;
	out.z = az! + (bz! - az!) * k;
	out.yaw = Math.atan2(bx! - ax!, az! - bz!);
	out.share = t / n;
}
