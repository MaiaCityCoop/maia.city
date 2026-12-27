// What the place does to sound: which room one stands in, and what stands between a noise and the
// ear. Both follow from the walls of the map and from places alone, cell by cell, so the same place
// always sounds the same and nothing is worked out twice.
import type { RoomName } from './echo';

/** What the ear needs of city/outlines.ts. */
export type Standing = {
	/** Absolute height of the highest roof over a place, or null in the open. */
	roof(x: number, z: number): number | null;
};
type HeightAt = (x: number, z: number) => number;

/** Metres of one cell of listeners, metres looked around, and metres of one step. */
const [CELL, LOOK, STEP] = [3, 66, 2.5] as const;
const WAYS = 12;
const MOST = 6000;
/** Metres a wall must rise over the line of sight to hide what is behind it altogether. */
const HIDES = 9;

export class Place {
	private readonly rooms = new Map<number, RoomName>();
	private readonly hidden = new Map<string, number>();

	constructor(
		private readonly walls: Standing,
		private readonly ground: HeightAt
	) {}

	/** The room under the open sky at a place, for ears `above` metres over the street. */
	room(x: number, z: number, above: number): RoomName {
		// Over the roofs nothing answers any more.
		if (above > 26) return 'field';
		const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
		const key = i * 65536 + j;
		let name = this.rooms.get(key);
		if (!name) {
			name = this.look((i + 0.5) * CELL, (j + 0.5) * CELL);
			if (this.rooms.size > MOST) this.rooms.clear();
			this.rooms.set(key, name);
		}
		return name;
	}

	private look(x: number, z: number): RoomName {
		const { walls } = this;
		if (walls.roof(x, z) !== null) return 'passage';
		const far = new Float32Array(WAYS);
		for (let k = 0; k < WAYS; k++) {
			const [dx, dz] = [Math.cos((k / WAYS) * 6.2832), Math.sin((k / WAYS) * 6.2832)];
			let d = STEP;
			while (d < LOOK && walls.roof(x + dx * d, z + dz * d) === null) d += STEP;
			far[k] = d;
		}
		const open = far.filter((d) => d >= LOOK).length;
		// Across: the narrowest of all ways through this place.
		let across = Number.POSITIVE_INFINITY;
		for (let k = 0; k < WAYS / 2; k++) across = Math.min(across, far[k]! + far[k + WAYS / 2]!);
		const mean = far.reduce((sum, d) => sum + d, 0) / WAYS;
		if (open >= 8) return 'field';
		if (!open && mean < 14) return 'yard';
		if (across < 9) return 'lane';
		return across < 34 ? 'street' : 'square';
	}

	/** How much is in the way from the ear to a source: 0 nothing, 1 a house. */
	between(ear: { x: number; y: number; z: number }, x: number, y: number, z: number): number {
		const [i, k] = [Math.floor(ear.x / CELL), Math.floor(ear.z / CELL)];
		// What is far off is looked at more coarsely.
		const far = Math.hypot(x - ear.x, z - ear.z);
		const wide = far < 60 ? 3 : 8;
		const [u, w] = [Math.floor(x / wide), Math.floor(z / wide)];
		const key = `${i},${k},${Math.floor(ear.y / 4)},${wide},${u},${w}`;
		let much = this.hidden.get(key);
		if (much === undefined) {
			const from = [(i + 0.5) * CELL, ear.y, (k + 0.5) * CELL] as const;
			much = this.shade(from, [(u + 0.5) * wide, y, (w + 0.5) * wide]);
			if (this.hidden.size > MOST) this.hidden.clear();
			this.hidden.set(key, much);
		}
		return much;
	}

	private shade(
		a: readonly [number, number, number],
		b: readonly [number, number, number]
	): number {
		const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
		const steps = Math.min(Math.ceil(long / 4), 70);
		let most = 0;
		for (let s = 1; s < steps && most < 1; s++) {
			const u = s / steps;
			const roof = this.walls.roof(a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u);
			if (roof === null) continue;
			// Sound bends over an edge: the higher the wall over the line, the less gets over.
			most = Math.max(most, Math.min((roof - (a[1] + (b[1] - a[1]) * u)) / HIDES, 1));
		}
		return most;
	}

	/** Height of the street at a place. */
	street(x: number, z: number): number {
		return this.ground(x, z);
	}
}

/** Trees in a grid of cells: how full of leaves the air around a listener is, from 0 to 1. */
export class Crowns {
	private readonly cells = new Map<number, number>();
	private static readonly WIDE = 16;

	constructor(trees: Iterable<readonly [number, number]>) {
		for (const [x, z] of trees) {
			const key = this.key(x, z);
			this.cells.set(key, (this.cells.get(key) ?? 0) + 1);
		}
	}

	private key(x: number, z: number): number {
		return Math.floor(x / Crowns.WIDE) * 65536 + Math.floor(z / Crowns.WIDE);
	}

	/** Weighted by how near the cells are, without a jump when one walks into the next. */
	near(x: number, z: number): number {
		const W = Crowns.WIDE;
		let sum = 0;
		for (let i = -2; i <= 2; i++)
			for (let j = -2; j <= 2; j++) {
				const many = this.cells.get(this.key(x + i * W, z + j * W));
				if (!many) continue;
				const cx = (Math.floor(x / W) + i + 0.5) * W;
				const cz = (Math.floor(z / W) + j + 0.5) * W;
				sum += many * Math.max(1 - Math.hypot(cx - x, cz - z) / 36, 0);
			}
		return 1 - Math.exp(-sum / 2.4);
	}
}
