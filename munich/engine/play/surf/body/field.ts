// A body as a field: how far a point is from the skin. It is a sum of simple swellings (muscles,
// bones, cloth), each held by one bone, melted into one another. A pose moves the bones first and
// the skin is grown afterwards, so a bent knee is really bent and not a folded tube.
import { type Bones, FLOATS, JOINT, type V3 } from './skeleton';

/** A swelling in the standing body: from a to b, thick ra to rb; `flat` squeezes it along z and
 * `wide` along x. Without b it is an egg with three radii. */
export type Lump = {
	bone: number;
	a: V3;
	b?: V3;
	r: V3 | readonly [number, number];
	wide?: number;
	flat?: number;
	/** Takes away instead of adding. */
	hollow?: boolean;
	/** A small thing (a nose, a lip) that keeps its shape instead of melting away. */
	fine?: boolean;
};

const TWIN: Record<number, number> = { 5: 8, 6: 9, 7: 10, 11: 14, 12: 15, 13: 16 };
/** The same on the other side. */
export const mirrored = (l: Lump): Lump => ({
	...l,
	bone: TWIN[l.bone] ?? l.bone,
	a: [-l.a[0], l.a[1], l.a[2]],
	...(l.b ? { b: [-l.b[0], l.b[1], l.b[2]] as V3 } : {})
});
/** Both sides from the left one. */
export const both = (list: readonly Lump[]): Lump[] => [...list, ...list.map(mirrored)];

/** Numbers of one swelling: middle, way or radii, thickness, squeezes, and what it is. */
const SIZE = 12;
const [EGG, ROD, HOLLOW] = [0, 1, 2];
/** How far fine things melt, as a share of the others. */
const FINE = 0.3;

/** A group of swellings that melt together over `melt` metres. */
export class Field {
	private readonly data: Float64Array;
	/** The bones in use, and where the swellings of each end in the list. */
	private readonly used: number[];
	private readonly ends: number[] = [];
	private now!: Bones;

	constructor(
		lumps: readonly Lump[],
		private readonly melt: number,
		/** Metres everything is thicker: a layer of cloth. */
		private readonly more = 0
	) {
		this.used = [...new Set(lumps.map((l) => l.bone))];
		const sorted = this.used.flatMap((bone) => {
			const own = lumps.filter((l) => l.bone === bone);
			this.ends.push((this.ends.at(-1) ?? 0) + own.length);
			return own;
		});
		this.data = new Float64Array(sorted.length * SIZE);
		sorted.forEach((l, i) => {
			const o = i * SIZE;
			this.data.set(l.a, o);
			const kind = l.hollow ? HOLLOW : l.b ? ROD : EGG;
			this.data[o + 10] = kind;
			this.data[o + 11] = l.fine ? 1 : 0;
			if (l.b) {
				const [x, y, z] = [l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]];
				this.data.set([x, y, z, l.r[0], l.r[1], 1 / (l.wide ?? 1), 1 / (l.flat ?? 1)], o + 3);
			} else this.data.set([l.r[0], l.r[1], l.r[2] ?? l.r[1]], o + 3);
		});
	}

	/** Takes a pose; every question after it is about that pose. */
	pose(bones: Bones): this {
		this.now = bones;
		return this;
	}

	/** Metres from the skin, negative inside. This is asked some hundred thousand times a body. */
	at(x: number, y: number, z: number): number {
		const { now, data, melt, more, used, ends } = this;
		const wide = melt * 6;
		let [sum, small] = [1e-30, 0];
		const keen = melt * FINE;
		let cut = -1e9;
		let i = 0;
		for (let k = 0; k < used.length; k++) {
			const o = used[k]! * FLOATS;
			const j = JOINT[used[k]!]!;
			const dx = x - now[o + 9]!;
			const dy = y - now[o + 10]!;
			const dz = z - now[o + 11]!;
			const lx = j[0] + now[o]! * dx + now[o + 1]! * dy + now[o + 2]! * dz;
			const ly = j[1] + now[o + 3]! * dx + now[o + 4]! * dy + now[o + 5]! * dz;
			const lz = j[2] + now[o + 6]! * dx + now[o + 7]! * dy + now[o + 8]! * dz;
			for (const end = ends[k]!; i < end; i++) {
				const q = i * SIZE;
				const kind = data[q + 10]!;
				const [px, py, pz] = [lx - data[q]!, ly - data[q + 1]!, lz - data[q + 2]!];
				const d = (kind === ROD ? rod(data, q, px, py, pz) : egg(data, q, px, py, pz)) - more;
				if (kind === HOLLOW) cut = Math.max(cut, -d - more * 2);
				else if (data[q + 11]) small += d < wide * FINE ? Math.exp(-d / keen) : 0;
				else if (d < wide) sum += Math.exp(-d / melt);
			}
		}
		let d = -melt * Math.log(sum);
		if (small) d = -keen * Math.log(Math.exp(Math.min(-d / keen, 90)) + small);
		if (cut < d - 0.012) return d;
		// Hollows are cut in softly, too.
		const h = Math.min(Math.max(0.5 + (0.5 * (cut - d)) / 0.006, 0), 1);
		return d + (cut - d) * h + 0.006 * h * (1 - h);
	}

	/** The way out of the skin at a point. */
	out(x: number, y: number, z: number, n: number[], e = 0.002): void {
		const a = this.at(x + e, y - e, z - e);
		const b = this.at(x - e, y - e, z + e);
		const c = this.at(x - e, y + e, z - e);
		const d = this.at(x + e, y + e, z + e);
		const [u, v, w] = [a - b - c + d, -a - b + c + d, -a + b - c + d];
		const l = Math.sqrt(u * u + v * v + w * w) || 1;
		n[0] = u / l;
		n[1] = v / l;
		n[2] = w / l;
	}
}

function egg(data: Float64Array, o: number, x: number, y: number, z: number): number {
	const rx = data[o + 3]!;
	const ry = data[o + 4]!;
	const rz = data[o + 5]!;
	const a = x / rx;
	const b = y / ry;
	const c = z / rz;
	const near = Math.sqrt(a * a + b * b + c * c);
	if (near < 1e-4) return -Math.min(rx, rz);
	const [u, v, w] = [a / rx, b / ry, c / rz];
	return (near * (near - 1)) / Math.sqrt(u * u + v * v + w * w);
}
function rod(data: Float64Array, o: number, x: number, y: number, z: number): number {
	const bx = data[o + 3]!;
	const by = data[o + 4]!;
	const bz = data[o + 5]!;
	const t = Math.min(Math.max((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz), 0), 1);
	const dx = (x - bx * t) * data[o + 8]!;
	const dy = y - by * t;
	const dz = (z - bz * t) * data[o + 9]!;
	return Math.sqrt(dx * dx + dy * dy + dz * dz) - data[o + 6]! - (data[o + 7]! - data[o + 6]!) * t;
}
