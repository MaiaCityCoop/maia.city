// A body as a field: how far a point is from its skin. It is a list of simple swellings, bones,
// muscles, a nose, each melted into what came before it, so that nothing ever ends in a seam.
import type { V3 } from '../shape';

export type Lump = {
	/** An egg around `a` with three radii, or a rod from `a` to `b`, thick r[0] to r[1]. */
	a: V3;
	b?: V3;
	r: readonly number[];
	/** Metres over which it melts into the rest. */
	k: number;
	/** Takes away instead of adding. */
	cut?: boolean;
	/** Squeezes a rod: above 1 it is broader along x, or along z. */
	wide?: number;
	deep?: number;
	/** Metres it is pushed away at a height, to let an arm end where the trunk goes on alone. */
	away?: (y: number) => number;
};

export const soft = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** Numbers of a lump in a row: where it is, its size, how it melts, and a ball around it. */
const SIZE = 17;
const [ROD, CUT] = [1, 2];
/** Metres from which on nobody asks how far it is, so that far lumps need not be looked at. */
const FAR = 0.2;

function row(l: Lump): number[] {
	const { a, b, r, k, wide = 1, deep = 1 } = l;
	const way = b ? [b[0] - a[0], b[1] - a[1], b[2] - a[2]] : [0, 0, 0];
	const long = Math.hypot(...way);
	const thick = Math.max(...r) * Math.max(wide, deep, 1);
	return [
		...[a[0], a[1], a[2], way[0]!, way[1]!, way[2]!, long * long || 1],
		...[r[0]!, r[1]!, r[2] ?? 0, k, 1 / wide, 1 / deep],
		...[a[0] + way[0]! / 2, a[1] + way[1]! / 2, a[2] + way[2]! / 2, long / 2 + thick]
	];
}

/** Both halves are the same: a lump on the right stands for its twin on the left. */
export class Field {
	private readonly rows: Float64Array;
	private readonly kinds: Uint8Array;
	private readonly away: (Lump['away'] | undefined)[];

	constructor(lumps: readonly Lump[]) {
		this.rows = Float64Array.from(lumps.flatMap(row));
		this.kinds = Uint8Array.from(lumps, (l) => (l.b ? ROD : 0) + (l.cut ? CUT : 0));
		this.away = lumps.map((l) => l.away);
	}

	/** Metres from the skin, negative inside; asked some hundred thousand times a wardrobe. */
	at(x: number, y: number, z: number): number {
		const { rows, kinds, away } = this;
		const side = Math.abs(x);
		let d = FAR;
		for (let i = 0; i < kinds.length; i++) {
			const o = i * SIZE;
			const k = rows[o + 10]!;
			const kind = kinds[i]!;
			const bx = side - rows[o + 13]!;
			const by = y - rows[o + 14]!;
			const bz = z - rows[o + 15]!;
			// Too far off to change anything.
			const most = rows[o + 16]! + k + (kind & CUT ? Math.max(-d, 0) : Math.max(d, 0)) + 0.004;
			if (bx * bx + by * by + bz * bz > most * most) continue;
			let e =
				kind & ROD
					? rod(rows, o, side - rows[o]!, y - rows[o + 1]!, z - rows[o + 2]!)
					: egg(rows, o, side - rows[o]!, y - rows[o + 1]!, z - rows[o + 2]!);
			const off = away[i];
			if (off) e += off(y);
			if (kind & CUT) {
				const h = Math.max(k - Math.abs(d + e), 0) / k;
				d = Math.max(d, -e) + h * h * k * 0.25;
			} else {
				const h = Math.max(k - Math.abs(d - e), 0) / k;
				d = Math.min(d, e) - h * h * k * 0.25;
			}
		}
		return d;
	}

	/** The way out of the skin at a point. */
	out([x, y, z]: V3, e = 0.0015): V3 {
		const a = this.at(x + e, y - e, z - e);
		const b = this.at(x - e, y - e, z + e);
		const c = this.at(x - e, y + e, z - e);
		const d = this.at(x + e, y + e, z + e);
		const n = [a - b - c + d, -a - b + c + d, -a + b - c + d];
		const long = Math.hypot(...n) || 1;
		return [n[0]! / long, n[1]! / long, n[2]! / long];
	}

	/**
	 * Metres from an inner point to the skin along a direction, `most` at the farthest. Whoever
	 * knows about how far it is says so in `near`; where that is outside it starts from within.
	 */
	reach(from: V3, way: V3, most: number, near = 0): number {
		let r = near;
		if (near && this.at(from[0] + way[0] * r, from[1] + way[1] * r, from[2] + way[2] * r) > -1e-3)
			r = 0;
		for (let i = 0; i < 40; i++) {
			const d = this.at(from[0] + way[0] * r, from[1] + way[1] * r, from[2] + way[2] * r);
			if (d > -2e-4) return r;
			r += Math.max(-d * 0.9, 4e-4);
			if (r >= most) return most;
		}
		return r;
	}

	/** How much of the sky a point of the skin sees, 1 in the open: armpits, chins, collars. */
	open(p: V3, n: V3, wide = 1): number {
		let dark = 0;
		for (const [far, weight] of [
			[0.015, 0.3],
			[0.045, 0.4],
			[0.1, 0.5]
		] as const) {
			const t = far * wide;
			const d = this.at(p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t);
			dark += (weight * Math.min(Math.max(t - d, 0), t)) / t;
		}
		return Math.max(1 - dark, 0.12);
	}
}

function egg(q: Float64Array, o: number, x: number, y: number, z: number): number {
	const rx = q[o + 7]!;
	const ry = q[o + 8]!;
	const rz = q[o + 9]!;
	const u = x / rx;
	const v = y / ry;
	const w = z / rz;
	const near = Math.sqrt(u * u + v * v + w * w);
	if (near < 1e-4) return -Math.min(rx, ry, rz);
	const a = u / rx;
	const b = v / ry;
	const c = w / rz;
	return (near * (near - 1)) / Math.sqrt(a * a + b * b + c * c);
}

function rod(q: Float64Array, o: number, x: number, y: number, z: number): number {
	const bx = q[o + 3]!;
	const by = q[o + 4]!;
	const bz = q[o + 5]!;
	const t = Math.min(Math.max((x * bx + y * by + z * bz) / q[o + 6]!, 0), 1);
	const dx = (x - bx * t) * q[o + 11]!;
	const dy = y - by * t;
	const dz = (z - bz * t) * q[o + 12]!;
	return Math.sqrt(dx * dx + dy * dy + dz * dz) - q[o + 7]! - (q[o + 8]! - q[o + 7]!) * t;
}
