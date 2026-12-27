// Where the walls of a house end under its roof. The roofs are laid over a simpler outline than the
// walls: at a jog, or along a wall that bends a little, the slope begins further in than the wall
// stands, and with an overhang it is already below the eaves there. A wall that went on to the eaves
// all the same would stand up behind the tiles as a strip without a back, and beside a roof that
// begins further in one would look down into the house.
import { face, type Spot } from './frame';
import type { Baked, House, Stretch } from './houses';
import type { Skin, Soup } from './soup';

/** The end of a wall's top: metres below the eaves, and the spot where the roof begins. */
export type End = { low: number; x: number; z: number; far: number };
export type Crest = (s: Stretch) => readonly [End, End];

/** Metres between a wall and its own roof; what is further off belongs to something else. */
const MOST = 1;
/** Numbers kept for a triangle: three corners on the plan, one height, and its slope along x and z. */
const EACH = 9;

/** The triangles of a roof that look up. */
function slopesOf(h: House, c: Baked): Float64Array {
	const out = new Float64Array(((h.at.to - h.at.from) / 3) * EACH);
	let n = 0;
	for (let t = h.at.from; t < h.at.to; t += 3) {
		for (let k = 0; k < 3; k++) {
			const v = h.at.point + c.roofIndex[t + k]!;
			out[n + k * 2] = c.roofXZ[v * 2]! / 100;
			out[n + k * 2 + 1] = c.roofXZ[v * 2 + 1]! / 100;
			out[n + 6 + k] = c.roofY[v]! / 100;
		}
		const [ux, uz] = [out[n + 2]! - out[n]!, out[n + 3]! - out[n + 1]!];
		const [wx, wz] = [out[n + 4]! - out[n]!, out[n + 5]! - out[n + 1]!];
		const [y, uy, wy] = [out[n + 6]!, out[n + 7]! - out[n + 6]!, out[n + 8]! - out[n + 6]!];
		const [nx, ny, nz] = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
		if (ny < 1e-6 || ny < 0.1 * Math.hypot(nx, ny, nz)) continue;
		out[n + 6] = y;
		out[n + 7] = -nx / ny;
		out[n + 8] = -nz / ny;
		n += EACH;
	}
	return out.subarray(0, n);
}

/**
 * Looks for the spot of a roof that lies nearest to x, z on the plan, and how low it is there. It
 * runs for every corner of the city while the page opens, so it makes nothing but its answer.
 */
function endAt(roof: Float64Array, x: number, z: number): End {
	const end: End = { low: 0, x, z, far: 0 };
	let least = MOST * MOST;
	for (let n = 0; n < roof.length && least > 0; n += EACH) {
		let near = Infinity;
		let px = x;
		let pz = z;
		let left = 0;
		for (let k = 0; k < 6; k += 2) {
			const ax = roof[n + k]!;
			const az = roof[n + k + 1]!;
			const dx = roof[n + ((k + 2) % 6)]! - ax;
			const dz = roof[n + ((k + 2) % 6) + 1]! - az;
			if (dx * (z - az) > dz * (x - ax)) left++;
			const on = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
			const t = Math.min(Math.max(on, 0), 1);
			const far = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
			if (far >= near) continue;
			near = far;
			px = ax + dx * t;
			pz = az + dz * t;
		}
		// On the same side of all three edges it lies in the triangle.
		if (left % 3 === 0) {
			near = 0;
			px = x;
			pz = z;
		}
		if (near >= least) continue;
		least = near;
		const y = roof[n + 6]! + (px - roof[n]!) * roof[n + 7]! + (pz - roof[n + 1]!) * roof[n + 8]!;
		end.low = y < -0.02 ? Math.min(-y, MOST) : 0;
		end.x = px;
		end.z = pz;
		end.far = Math.sqrt(near);
	}
	return end;
}

/** Asks both ends of a stretch of wall. A flat roof ends in a parapet, which stands on its own. */
export function crestOf(h: House, c: Baked): Crest | undefined {
	if (h.cover === 'deck') return undefined;
	let roof: Float64Array | undefined;
	let last: Stretch | undefined;
	let ends: readonly [End, End];
	return (s) => {
		if (s === last) return ends;
		roof ??= slopesOf(h, c);
		// Mostly this stretch begins where the last one ended.
		const joined = last && last.bx === s.ax && last.bz === s.az;
		const from = joined ? ends[1] : endAt(roof, s.ax, s.az);
		last = s;
		return (ends = [from, endAt(roof, s.bx, s.bz)]);
	};
}

/** Closes the slot between the top of a wall and a roof that begins further in. */
export function closed(soup: Soup, h: House, s: Stretch, skin: Skin): void {
	const [a, b] = h.crest?.(s) ?? [];
	// Narrower than a hand it lies in the shade of the eaves, and costs more than anyone would see.
	if (!a || !b || a.far + b.far < 0.2 || (a.far + b.far) * s.length < 2) return;
	const eaves = h.base + h.eaves;
	const spots: Spot[] = [
		[s.ax, eaves - a.low, s.az],
		[s.bx, eaves - b.low, s.bz]
	];
	if (b.far > 0.02) spots.push([b.x, eaves - b.low, b.z]);
	if (a.far > 0.02) spots.push([a.x, eaves - a.low, a.z]);
	face(soup, spots, [0, 1, 0], skin);
}
