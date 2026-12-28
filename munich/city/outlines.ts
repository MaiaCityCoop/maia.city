// Where the walls are: every building's outline with its heights, and a quick way to ask what
// stands at a point. The camera, the walker and the gates use it.
import type { Arrays } from './pack';

export type Ring = [number, number][];
export type Outline = {
	i: number;
	base: number;
	bottom: number;
	top: number;
	ring: Ring;
	/** Its inner courtyards. */
	holes?: Ring[];
	/** Its walls, x and z of both ends of each, once a way was broken through them: from then on the
	 * ring also runs along lines where no wall is. */
	walls?: number[];
};

/** The corners of a ring as the bake has them: whole centimetres, x and z. */
class Corners {
	constructor(
		private readonly points: Int32Array | Float64Array,
		private readonly from: number,
		private readonly length: number,
		private readonly per = 100
	) {}

	pairs(): Ring {
		const { points, from, per } = this;
		return Array.from({ length: this.length }, (_, k) => [
			points[(from + k) * 2]! / per,
			points[(from + k) * 2 + 1]! / per
		]);
	}

	/** The same as `within`, asked of the numbers. */
	hold(x: number, z: number): boolean {
		const { points, per } = this;
		const first = this.from * 2;
		const end = first + this.length * 2;
		let hit = false;
		let before = end - 2;
		let bz = points[before + 1]! / per;
		for (let i = first; i < end; i += 2) {
			const az = points[i + 1]! / per;
			if (az > z !== bz > z) {
				const ax = points[i]! / per;
				if (x < ((points[before]! / per - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
			}
			bz = az;
			before = i;
		}
		return hit;
	}
}

/**
 * A house of the map. A pair for every corner of the city is a quarter of a million of them, and
 * while the city is built everybody asks for them: so they are made when the first one asks, and
 * let go when it stands. Whoever asks later gets them made anew.
 */
class House implements Outline {
	holes?: Ring[];
	walls?: number[];
	private kept?: Ring;
	private rests = false;

	constructor(
		readonly i: number,
		readonly base: number,
		readonly bottom: number,
		readonly top: number,
		private corners: Corners
	) {}

	get ring(): Ring {
		if (this.kept) return this.kept;
		const ring = this.corners.pairs();
		if (!this.rests) this.kept = ring;
		return ring;
	}

	/** What is cut is no longer as the bake has it, and stays to the last bit as it was cut. */
	set ring(ring: Ring) {
		this.corners = new Corners(Float64Array.from(ring.flat()), 0, ring.length, 1);
		this.kept = this.rests ? undefined : ring;
	}

	rest(): void {
		this.rests = true;
		this.kept = undefined;
	}

	has(x: number, z: number): boolean {
		return this.corners.hold(x, z);
	}
}

/** Lets go of the pairs of a whole city, once everything that is built from them stands. */
export function restOutlines(list: readonly Outline[]): void {
	for (const o of list) if (o instanceof House) o.rest();
}

/** Whether a place lies within the line round a house. */
export const covers = (o: Outline, x: number, z: number): boolean =>
	o instanceof House ? o.has(x, z) : within(o.ring, x, z);

/** The baked houses a list was read from. */
const sources = new WeakMap<readonly Outline[], Arrays>();
export const bakedIn = (list: readonly Outline[]): Arrays | undefined => sources.get(list);

/** What hangs over the ways that were cut through a list of houses: a body for each. */
const hangs = new WeakMap<readonly Outline[], Outline[]>();
export function hungOver(list: readonly Outline[]): Outline[] {
	let hung = hangs.get(list);
	if (!hung) hangs.set(list, (hung = []));
	return hung;
}

export function readOutlines(arrays: Arrays): Outline[] {
	const { info, rings, points } = arrays as unknown as {
		info: Float32Array;
		rings: Uint16Array;
		points: Int32Array;
	};
	const list: Outline[] = [];
	let point = 0;
	for (let at = 0; at < rings.length; ) {
		const i = rings[at]!;
		const [size, ...courts] = rings.subarray(at + 2, at + 2 + rings[at + 1]!);
		const [base, bottom, , top] = info.subarray(i * 6, i * 6 + 4);
		const o = new House(i, base!, bottom!, top!, new Corners(points, point, size!));
		point += size!;
		if (courts.length)
			o.holes = courts.map((many) => new Corners(points, (point += many) - many, many).pairs());
		list.push(o);
		at += 3 + courts.length;
	}
	sources.set(list, arrays);
	return list;
}

export function within(ring: Ring, x: number, z: number): boolean {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [ax, az] = ring[i]!;
		const [bx, bz] = ring[j]!;
		if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
	}
	return hit;
}

const CELL = 32;
/** A cell's number: the city is asked millions of times, and a name for each took longer than the
 * search itself. */
const cellOf = (i: number, j: number) => (i + 0x8000) * 0x10000 + j + 0x8000;
const low = (o: Outline): boolean => o.bottom < 2;
/** An outline and the box around it, which most questions about it miss. A way cut through a house
 * later stays inside. */
type Boxed = { o: Outline; west: number; east: number; north: number; south: number };

export class Walls {
	private cells = new Map<number, Boxed[]>();
	/** What hangs over ways that were cut later than this was built joins at the next question. */
	private readonly hung: readonly Outline[];
	private known = 0;

	constructor(readonly list: Outline[]) {
		this.hung = hungOver(list);
		this.put(list);
	}

	private put(some: readonly Outline[]): void {
		for (const o of some) {
			let [west, east, north, south] = [Infinity, -Infinity, Infinity, -Infinity];
			for (const [x, z] of o.ring) {
				west = Math.min(west, x);
				east = Math.max(east, x);
				north = Math.min(north, z);
				south = Math.max(south, z);
			}
			const boxed = { o, west, east, north, south };
			for (let i = Math.floor(west / CELL); i <= Math.floor(east / CELL); i++)
				for (let j = Math.floor(north / CELL); j <= Math.floor(south / CELL); j++) {
					const key = cellOf(i, j);
					const cell = this.cells.get(key);
					if (cell) cell.push(boxed);
					else this.cells.set(key, [boxed]);
				}
		}
	}

	/** The houses a place lies in. */
	at(x: number, z: number): Outline[] {
		const here: Outline[] = [];
		this.each(x, z, (o) => void here.push(o));
		return here;
	}

	/** Tells of the houses a place lies in, until somebody says true. */
	private each(x: number, z: number, tell: (o: Outline) => unknown): boolean {
		if (this.known < this.hung.length) {
			this.put(this.hung.slice(this.known));
			this.known = this.hung.length;
		}
		const cell = this.cells.get(cellOf(Math.floor(x / CELL), Math.floor(z / CELL)));
		if (!cell) return false;
		for (const { o, west, east, north, south } of cell)
			if (x >= west && x <= east && z >= north && z <= south && covers(o, x, z) && tell(o))
				return true;
		return false;
	}

	/** The highest roof over a point, as an absolute height, or null in the open. */
	roof(x: number, z: number): number | null {
		const here = this.at(x, z);
		return here.length ? Math.max(...here.map((o) => o.base + o.top)) : null;
	}

	/** True when a walker of 1.8 m cannot stand here. An archway high enough lets them pass. */
	blocks(x: number, z: number, reach = 0.35): boolean {
		return (
			this.each(x, z, low) ||
			this.each(x + reach, z, low) ||
			this.each(x - reach, z, low) ||
			this.each(x, z + reach, low) ||
			this.each(x, z - reach, low)
		);
	}
}
