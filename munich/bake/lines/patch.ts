// The ground around one stop in squares of twenty centimetres: what lies there, and what already
// stands there. The stop's post, its shelter and its board ask it for room.
import { CORE, inBox, type Pt } from '../../city/geo';
import { PROPS } from '../../city/layers';
import type { Walls } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import { KINDS, LOWER } from '../../engine/ground/kinds';

const STEP = 0.2;
const HALF = 26;
const SIZE = Math.round((2 * HALF) / STEP);
/** Whole numbers a piece of the ground has in the baked file. */
const WORDS = 9;

/** Good to stand on, only with a pinch (a verge), driven on, a cycle path, or shut. */
export const FLOOR = { open: 0, verge: 1, road: 2, cycle: 3, shut: 4 } as const;
const LOW = new Set<string>([...LOWER.map((k) => k.name), 'steelflush', 'grooveflush', 'rail']);
const CLASS = KINDS.map((k) => {
	if (LOW.has(k.name)) return FLOOR.road;
	if (k.surface === 'cycle') return FLOOR.cycle;
	if (k.surface === 'water') return FLOOR.shut;
	return k.surface === 'grass' || k.surface === 'wood' ? FLOOR.verge : FLOOR.open;
});

/** Metres kept free around the middle of what the map says stands there. */
const ROOM: Partial<Record<(typeof PROPS)[number], number>> = {
	...{ tree: 0.75, lamp: 0.45, bench: 1, bin: 0.5, signal: 0.45, bollard: 0.3, postbox: 0.6 },
	...{ fountain: 3, bikerack: 1.2, artwork: 1.5, info: 0.6 }
};

type Piece = { box: number; x: number; z: number; from: number; index: number; count: number };

export class Ground {
	private readonly pieces: (Piece & { kind: number })[] = [];
	private readonly xz: Uint16Array;
	private readonly index: Uint32Array;
	readonly props: { x: number; z: number; r: number }[] = [];

	constructor(
		ground: Arrays,
		props: Arrays,
		readonly walls: Walls
	) {
		const { pieces, kinds, xz, index } = ground as {
			pieces: Int32Array;
			kinds: Uint8Array;
			xz: Uint16Array;
			index: Uint32Array;
		};
		[this.xz, this.index] = [xz, index];
		for (let i = 0; i < kinds.length; i++) {
			const [, core, x, z, box, from, , at, count] = pieces.subarray(i * WORDS, (i + 1) * WORDS);
			// The centre is there twice, fine and coarse.
			if (!core && inBox(x! + box! / 2, z! + box! / 2, CORE)) continue;
			this.pieces.push({
				box: box!,
				x: x!,
				z: z!,
				from: from!,
				index: at!,
				count: count!,
				kind: kinds[i]!
			});
		}
		const at = props.at as Int32Array;
		for (let i = 0; i < at.length; i += 3) {
			const r = ROOM[PROPS[at[i]!]!];
			if (r) this.props.push({ x: at[i + 1]! / 100, z: at[i + 2]! / 100, r });
		}
	}

	/** Calls back with the corners of every piece of paving that may touch the square. */
	near(x: number, z: number, each: (corners: Pt[], kind: number) => void): void {
		for (const p of this.pieces) {
			if (p.x > x + HALF || p.x + p.box < x - HALF) continue;
			if (p.z > z + HALF || p.z + p.box < z - HALF) continue;
			const corner = (i: number): Pt => {
				const v = p.from + this.index[p.index + i]!;
				const [a, b] = [this.xz[v * 2]!, this.xz[v * 2 + 1]!];
				return [p.x + (a / 65535) * p.box, p.z + (b / 65535) * p.box];
			};
			for (let i = 0; i < p.count; i += 3) each([corner(i), corner(i + 1), corner(i + 2)], p.kind);
		}
	}
}

export class Patch {
	private readonly cells = new Uint8Array(SIZE * SIZE);

	constructor(
		ground: Ground,
		readonly x: number,
		readonly z: number
	) {
		ground.near(x, z, (corners, kind) => this.fill(corners, CLASS[kind]!));
		for (const o of ground.walls.list)
			if (o.bottom < 2.6 && this.meets(o.ring)) this.fill(o.ring, FLOOR.shut);
		for (const p of ground.props) if (this.has(p.x, p.z)) this.shut(p.x, p.z, p.r);
	}

	private has(x: number, z: number): boolean {
		return Math.abs(x - this.x) < HALF && Math.abs(z - this.z) < HALF;
	}

	/** Whether a house reaches into this patch, even one so large that all its corners lie outside. */
	private meets(ring: readonly Pt[]): boolean {
		const reach = (i: 0 | 1, mid: number) =>
			Math.min(...ring.map((p) => p[i])) < mid + HALF &&
			Math.max(...ring.map((p) => p[i])) > mid - HALF;
		return reach(0, this.x) && reach(1, this.z);
	}

	private fill(ring: readonly Pt[], value: number): void {
		const row = (z: number) => (z - this.z + HALF) / STEP - 0.5;
		const col = (x: number) => (x - this.x + HALF) / STEP - 0.5;
		const rows = ring.map((p) => row(p[1]));
		const last = Math.min(Math.floor(Math.max(...rows)), SIZE - 1);
		for (let j = Math.max(Math.ceil(Math.min(...rows)), 0); j <= last; j++) {
			const cuts: number[] = [];
			for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
				const [a, b] = [rows[i]!, rows[k]!];
				if (a > j === b > j) continue;
				const [p, q] = [col(ring[i]![0]), col(ring[k]![0])];
				cuts.push(p + ((j - a) / (b - a)) * (q - p));
			}
			cuts.sort((a, b) => a - b);
			for (let c = 0; c + 1 < cuts.length; c += 2) {
				const [a, b] = [
					Math.max(Math.ceil(cuts[c]!), 0),
					Math.min(Math.floor(cuts[c + 1]!), SIZE - 1)
				];
				if (b >= a) this.cells.fill(value, j * SIZE + a, j * SIZE + b + 1);
			}
		}
	}

	/** Nothing else can stand within `r` metres of here from now on. */
	shut(x: number, z: number, r: number): void {
		for (let dx = -r; dx <= r; dx += STEP)
			for (let dz = -r; dz <= r; dz += STEP) {
				const i = this.cell(x + dx, z + dz);
				// A road stays a road, so the kerb is still found beside a tree.
				if (i >= 0 && dx * dx + dz * dz <= r * r && this.cells[i] !== FLOOR.road)
					this.cells[i] = FLOOR.shut;
			}
	}

	private cell(x: number, z: number): number {
		const i = Math.floor((x - this.x + HALF) / STEP);
		const j = Math.floor((z - this.z + HALF) / STEP);
		return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i;
	}

	at(x: number, z: number): number {
		const i = this.cell(x, z);
		return i < 0 ? FLOOR.shut : this.cells[i]!;
	}

	/** The worst that lies within `r` metres. */
	worst(x: number, z: number, r: number): number {
		let out = this.at(x, z);
		for (let k = 0; k < 8; k++)
			out = Math.max(
				out,
				this.at(x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4))
			);
		return out;
	}
}
