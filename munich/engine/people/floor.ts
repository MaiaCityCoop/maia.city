// A plan of the centre in half-metre squares: which surface lies there, where the walls are and
// what is already taken. Everyone and everything that is put on the street asks it for room.
import { CORE, type Pt } from '../../city/geo';
import { SURFACES, type Surface } from '../../city/layers';
import type { Walls } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import { made } from '../render/queue';
import { Squares } from './squares';

export const CELL = 0.5;
export const WALL = 20;
/** Something stands here; and somebody's way already leads over it. */
const TAKEN = 0x80;
const WALKED = 0x40;
const GROUND = 0x3f;
const COLS = (CORE.maxX - CORE.minX) / CELL;
const ROWS = (CORE.maxZ - CORE.minZ) / CELL;
const WORDS = 9;

const number = (s: Surface) => SURFACES.indexOf(s);
const DRIVEN = [number('asphalt'), number('tram'), number('rail'), number('cycle')];
const SOFT = [number('grass'), number('wood'), number('water')];
/** What a square is good for, by its number: asked for millions of times, so looked up. */
const [DRIVES, WALKS] = [0, 1].map((walks) =>
	Uint8Array.from({ length: GROUND + 1 }, (_, s) =>
		walks ? +(s !== WALL && !DRIVEN.includes(s) && !SOFT.includes(s)) : +DRIVEN.includes(s)
	)
) as [Uint8Array, Uint8Array];
const { minX: LEFT, minZ: TOP } = CORE;

export class Floor {
	private cells = new Uint8Array(COLS * ROWS).fill(number('pavement'));
	/** Centimetres the paving lies above the terrain; a carriageway is a kerb lower. */
	private lifts = new Int8Array(COLS * ROWS);
	private kept?: Squares;

	/** With a ground and walls it is laid at once, without them by whoever asks `laying`. */
	constructor(ground?: Arrays, walls?: Walls) {
		if (ground && walls) made(this.laying(ground, walls));
	}

	/** Step by step: a million triangles are laid into it. */
	*laying(ground: Arrays, walls: Walls): Generator<void, this> {
		yield* this.lay(ground);
		for (const [i, o] of walls.list.entries()) {
			if (o.bottom < 2) this.fill(o.ring, WALL);
			if (i % 128 === 127) yield;
		}
		return this;
	}

	/** Everything is put up: from now on the plan is only asked, and from a tenth of the memory. */
	rest(): void {
		made(this.resting());
	}

	*resting(): Generator<void, void> {
		if (this.kept) return;
		this.kept = yield* Squares.of(this.cells, this.lifts, COLS);
		this.cells = new Uint8Array(0);
		this.lifts = new Int8Array(0);
	}

	/** What it takes in memory. */
	get bytes(): number {
		return this.kept?.bytes ?? this.cells.byteLength + this.lifts.byteLength;
	}

	private *lay(ground: Arrays): Generator<void, void> {
		const pieces = ground.pieces as Int32Array;
		const xz = ground.xz as Uint16Array;
		const index = ground.index as Uint32Array;
		// Centimetres above the terrain, stored as bytes around 128.
		const lift = ground.lift as Uint8Array | undefined;
		const corner: Pt[] = [
			[0, 0],
			[0, 0],
			[0, 0]
		];
		for (let p = 0; p < pieces.length; p += WORDS) {
			const [surface, core, x0, z0, size, v0, , i0, n] = pieces.subarray(p, p + WORDS);
			if (!core) continue;
			for (let i = i0!; i < i0! + n!; i += 3) {
				for (let k = 0; k < 3; k++) {
					const v = v0! + index[i + k]!;
					corner[k]![0] = x0! + (xz[v * 2]! / 65535) * size!;
					corner[k]![1] = z0! + (xz[v * 2 + 1]! / 65535) * size!;
				}
				const up = lift ? lift[v0! + index[i]!]! - 128 : 0;
				this.fill(corner, surface!, up);
				if (i % 1536 === 0) yield;
			}
		}
	}

	/** Sets every square whose middle lies in the ring, row by row. */
	private fill(ring: readonly Pt[], value: number, lift = 0): void {
		let [low, high] = [Infinity, -Infinity];
		for (const [, z] of ring) {
			low = Math.min(low, z);
			high = Math.max(high, z);
		}
		const from = Math.max(Math.ceil((low - CORE.minZ) / CELL - 0.5), 0);
		const to = Math.min(Math.floor((high - CORE.minZ) / CELL - 0.5), ROWS - 1);
		const cuts: number[] = [];
		for (let row = from; row <= to; row++) {
			const z = CORE.minZ + (row + 0.5) * CELL;
			cuts.length = 0;
			for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
				const [ax, az] = ring[i]!;
				const [bx, bz] = ring[j]!;
				if (az > z !== bz > z) cuts.push(ax + ((z - az) / (bz - az)) * (bx - ax));
			}
			if (cuts.length > 2) cuts.sort((a, b) => a - b);
			else if (cuts[0]! > cuts[1]!) cuts.reverse();
			for (let c = 0; c + 1 < cuts.length; c += 2) {
				const a = Math.max(Math.ceil((cuts[c]! - CORE.minX) / CELL - 0.5), 0);
				const b = Math.min(Math.floor((cuts[c + 1]! - CORE.minX) / CELL - 0.5), COLS - 1);
				if (b < a) continue;
				this.cells.fill(value, row * COLS + a, row * COLS + b + 1);
				if (lift) this.lifts.fill(lift, row * COLS + a, row * COLS + b + 1);
			}
		}
	}

	private index(x: number, z: number): number {
		const i = Math.floor((x - LEFT) / CELL);
		const j = Math.floor((z - TOP) / CELL);
		return i < 0 || j < 0 || i >= COLS || j >= ROWS ? -1 : j * COLS + i;
	}

	private cell(i: number): number {
		return this.kept ? this.kept.cell(i) : this.cells[i]!;
	}

	/** The surface here, or WALL. Outside the centre everything is wall. */
	at(x: number, z: number): number {
		const i = this.index(x, z);
		return i < 0 ? WALL : this.cell(i) & GROUND;
	}

	/** Metres the paving lies above the terrain here. */
	lift(x: number, z: number): number {
		const i = this.index(x, z);
		return i < 0 ? 0 : (this.kept ? this.kept.lift(i) : this.lifts[i]!) / 100;
	}

	is(x: number, z: number, surface: Surface): boolean {
		return this.at(x, z) === number(surface);
	}

	wall = (x: number, z: number) => this.at(x, z) === WALL;
	driven = (x: number, z: number) => DRIVES[this.at(x, z)] === 1;
	/** Paving that nobody drives on, whether or not something stands there. */
	walkable = (x: number, z: number) => WALKS[this.at(x, z)] === 1;
	taken = (x: number, z: number) => {
		const i = this.index(x, z);
		return i < 0 || (this.cell(i) & TAKEN) !== 0;
	};
	walked = (x: number, z: number) => {
		const i = this.index(x, z);
		return i < 0 || (this.cell(i) & WALKED) !== 0;
	};
	free = (x: number, z: number) => {
		const i = this.index(x, z);
		return i >= 0 && this.cell(i) < TAKEN && WALKS[this.cell(i) & GROUND] === 1;
	};
	/** Neither a thing nor a way: here people can stop without being run into. */
	calm = (x: number, z: number) => {
		const i = this.index(x, z);
		return i >= 0 && this.cell(i) < WALKED && WALKS[this.cell(i)] === 1;
	};

	/** Room for a round thing of this radius. */
	room(x: number, z: number, r: number, test = this.free): boolean {
		for (let dx = -r; dx <= r; dx += CELL)
			for (let dz = -r; dz <= r; dz += CELL)
				if (dx * dx + dz * dz <= r * r + 0.01 && !test(x + dx, z + dz)) return false;
		return test(x, z);
	}

	take(x: number, z: number, r: number): void {
		this.mark(x, z, r, TAKEN);
	}

	walk(x: number, z: number, r: number): void {
		this.mark(x, z, r, WALKED);
	}

	private mark(x: number, z: number, r: number, flag: number): void {
		if (this.kept)
			throw new Error('the plan of the streets is folded: nothing more finds room on it');
		for (let dx = -r; dx <= r; dx += CELL)
			for (let dz = -r; dz <= r; dz += CELL) {
				const i = this.index(x + dx, z + dz);
				if (i >= 0 && dx * dx + dz * dz <= r * r + 0.01) this.cells[i]! |= flag;
			}
	}

	/** Metres from a point in a direction to the first square that fails the test. */
	march(
		x: number,
		z: number,
		dx: number,
		dz: number,
		most: number,
		test: (x: number, z: number) => boolean
	): number {
		for (let d = 0; d <= most; d += CELL / 2) if (!test(x + dx * d, z + dz * d)) return d;
		return most;
	}

	/** The direction to the nearest square that passes the test, or null when there is none near. */
	toward(
		x: number,
		z: number,
		most: number,
		test: (x: number, z: number) => boolean
	): { x: number; z: number; far: number } | null {
		for (let r = CELL; r <= most; r += CELL) {
			let [sx, sz, hits] = [0, 0, 0];
			for (let a = 0; a < 24; a++) {
				const c = Math.cos((a / 12) * Math.PI);
				const s = Math.sin((a / 12) * Math.PI);
				if (!test(x + c * r, z + s * r)) continue;
				sx += c;
				sz += s;
				hits++;
			}
			const size = Math.hypot(sx, sz);
			if (hits && size > 0.2) return { x: sx / size, z: sz / size, far: r };
		}
		return null;
	}
}
