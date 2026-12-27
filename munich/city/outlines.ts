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
		const sizes = [...rings.subarray(at + 2, at + 2 + rings[at + 1]!)];
		const [ring, ...holes] = sizes.map((size): Ring => {
			const from = point;
			point += size;
			return Array.from({ length: size }, (_, k) => [
				points[(from + k) * 2]! / 100,
				points[(from + k) * 2 + 1]! / 100
			]);
		});
		const [base, bottom, , top] = info.subarray(i * 6, i * 6 + 4);
		const o: Outline = { i, base: base!, bottom: bottom!, top: top!, ring: ring! };
		if (holes.length) o.holes = holes;
		list.push(o);
		at += 2 + sizes.length;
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

export class Walls {
	private cells = new Map<string, Outline[]>();
	/** What hangs over ways that were cut later than this was built joins at the next question. */
	private readonly hung: readonly Outline[];
	private known = 0;

	constructor(readonly list: Outline[]) {
		this.hung = hungOver(list);
		this.put(list);
	}

	private put(some: readonly Outline[]): void {
		for (const o of some) {
			const xs = o.ring.map((p) => p[0]);
			const zs = o.ring.map((p) => p[1]);
			for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++)
				for (
					let j = Math.floor(Math.min(...zs) / CELL);
					j <= Math.floor(Math.max(...zs) / CELL);
					j++
				) {
					const key = `${i},${j}`;
					const cell = this.cells.get(key);
					if (cell) cell.push(o);
					else this.cells.set(key, [o]);
				}
		}
	}

	/** The houses a place lies in. */
	at(x: number, z: number): Outline[] {
		if (this.known < this.hung.length) {
			this.put(this.hung.slice(this.known));
			this.known = this.hung.length;
		}
		const cell = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
		return cell.filter((o) => within(o.ring, x, z));
	}

	/** The highest roof over a point, as an absolute height, or null in the open. */
	roof(x: number, z: number): number | null {
		const here = this.at(x, z);
		return here.length ? Math.max(...here.map((o) => o.base + o.top)) : null;
	}

	/** True when a walker of 1.8 m cannot stand here. An archway high enough lets them pass. */
	blocks(x: number, z: number, reach = 0.35): boolean {
		return [
			[0, 0],
			[reach, 0],
			[-reach, 0],
			[0, reach],
			[0, -reach]
		].some(([dx, dz]) => this.at(x + dx!, z + dz!).some((o) => o.bottom < 2));
	}
}
