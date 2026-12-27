// The front line of a stand: straight pieces and arcs that bend round the pitch, clockwise seen from
// above. Every row of a stand runs along that line, some metres further out, so on a bend rows are
// true arcs about one middle and a place is found by two numbers: `s` metres along the front line
// and `d` metres outwards from it, square to it.
import type { Pt } from '../../../city/geo';

/** A piece of the line, `long` metres measured at the front; `r` is the radius of a bend. */
export type Piece = { long: number; r?: number };
export type Edge = { from: Pt; heading: number; pieces: readonly Piece[] };

/** A spot of a stand: where it is and which way somebody looks who faces the pitch. */
export type Spot = { x: number; z: number; face: number };

type Laid = { s: number; long: number; r: number; x: number; z: number; h: number };
const known = new WeakMap<Edge, Laid[]>();

/** Where every piece begins. */
function laid(edge: Edge): Laid[] {
	let out = known.get(edge);
	if (out) return out;
	out = [];
	let [s, x, z, h] = [0, edge.from[0], edge.from[1], edge.heading];
	for (const { long, r = 0 } of edge.pieces) {
		out.push({ s, long, r, x, z, h });
		s += long;
		if (r) {
			// The middle of the bend lies to the right, where the pitch is.
			const [mx, mz] = [x + Math.cos(h) * r, z + Math.sin(h) * r];
			h += long / r;
			[x, z] = [mx - Math.cos(h) * r, mz - Math.sin(h) * r];
		} else [x, z] = [x + Math.sin(h) * long, z - Math.cos(h) * long];
	}
	known.set(edge, out);
	return out;
}

export const longOf = (edge: Edge): number => edge.pieces.reduce((a, p) => a + p.long, 0);

function pieceAt(edge: Edge, s: number): Laid {
	const all = laid(edge);
	let i = 0;
	while (i < all.length - 1 && s >= all[i + 1]!.s) i++;
	return all[i]!;
}

/** The spot `s` along the line and `d` out of it. */
export function at(edge: Edge, s: number, d: number): Spot {
	const p = pieceAt(edge, s);
	const u = s - p.s;
	const h = p.r ? p.h + u / p.r : p.h;
	const [lx, lz] = [-Math.cos(h), -Math.sin(h)];
	const face = h + Math.PI / 2;
	if (!p.r) return { x: p.x + Math.sin(h) * u + lx * d, z: p.z - Math.cos(h) * u + lz * d, face };
	const [mx, mz] = [p.x + Math.cos(p.h) * p.r, p.z + Math.sin(p.h) * p.r];
	return { x: mx + lx * (p.r + d), z: mz + lz * (p.r + d), face };
}

/** How much longer than the front line a row `d` out of it is at `s`. */
export function stretch(edge: Edge, s: number, d: number): number {
	const { r } = pieceAt(edge, s);
	return r ? (r + d) / r : 1;
}

/** Metres along a row `d` out of the line, from its beginning to `s`. */
export function run(edge: Edge, s: number, d: number): number {
	let sum = 0;
	for (const p of laid(edge)) {
		const u = Math.min(s - p.s, p.long);
		if (u > 0) sum += p.r ? (u * (p.r + d)) / p.r : u;
	}
	return sum;
}

/** The other way round: where along the front line a row is after `far` metres. */
export function sOf(edge: Edge, far: number, d: number): number {
	let left = far;
	const all = laid(edge);
	for (const p of all) {
		const k = p.r ? (p.r + d) / p.r : 1;
		if (left <= p.long * k || p === all[all.length - 1]) return p.s + left / k;
		left -= p.long * k;
	}
	return left;
}

/** Which spot of a stand a place is: `s` and `d`, or null where the line has no say. */
export function locate(
	edge: Edge,
	x: number,
	z: number,
	deep: number
): { s: number; d: number } | null {
	for (const p of laid(edge)) {
		if (!p.r) {
			const [dx, dz] = [x - p.x, z - p.z];
			const u = dx * Math.sin(p.h) - dz * Math.cos(p.h);
			const d = -dx * Math.cos(p.h) - dz * Math.sin(p.h);
			if (u >= 0 && u <= p.long && d >= 0 && d <= deep) return { s: p.s + u, d };
			continue;
		}
		const [dx, dz] = [x - p.x - Math.cos(p.h) * p.r, z - p.z - Math.sin(p.h) * p.r];
		const d = Math.hypot(dx, dz) - p.r;
		if (d < 0 || d > deep) continue;
		let turn = Math.atan2(-dz, -dx) - p.h;
		turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
		const u = turn * p.r;
		if (u >= -1e-6 && u <= p.long + 1e-6) return { s: p.s + Math.max(u, 0), d };
	}
	return null;
}
