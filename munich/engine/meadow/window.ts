// What the ground answered around the eye, kept as a picture for the graphics card. The picture is
// a window that rolls over the city: a place always lies at its own metres modulo the window's
// span, so walking only refills the rows that come into sight and nothing ever shifts.
import type { Box } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { type Green, type GreenAt, nothing, REACH } from './contract';

export type Size = {
	/** Points along one side, and metres between two of them. */
	side: number;
	step: number;
};

const byte = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255);
const wrap = (v: number, n: number) => ((v % n) + n) % n;

export class Window {
	/** Border, wear, wet and shade; meadow, flowers, bank and the way it is mown. */
	readonly look: Uint8Array;
	readonly kind: Uint8Array;
	readonly floor: Float32Array;
	/** Counts up whenever the pictures have to go to the card again. */
	version = 0;
	/** The window's first column and row, and those it is on its way to. */
	private x = NaN;
	private z = NaN;
	private readonly green: Green = nothing();
	private stale = 0;
	/** Boxes in which something else lies by now, in columns and rows: the next row to ask, the last. */
	private readonly anew: { i0: number; i1: number; j: number; j1: number }[] = [];

	constructor(
		private readonly ask: GreenAt,
		private readonly height: HeightAt | null,
		readonly size: Size,
		/** Where to keep the two pictures, if they are layers of a larger one. */
		into?: Uint8Array
	) {
		const n = size.side * size.side;
		this.look = into?.subarray(0, n * 4) ?? new Uint8Array(n * 4);
		this.kind = into?.subarray(n * 4, n * 8) ?? new Uint8Array(n * 4);
		this.floor = new Float32Array(height ? n : 0);
	}

	get span(): number {
		return this.size.side * this.size.step;
	}

	/** Brings the window around a place, asking about `most` points at a time or a row of them. */
	move(x: number, z: number, most: number): void {
		const { side, step } = this.size;
		const [toX, toZ] = [Math.floor(x / step) - side / 2, Math.floor(z / step) - side / 2];
		if (!(Math.abs(toX - this.x) < side && Math.abs(toZ - this.z) < side)) {
			[this.x, this.z] = [toX, toZ];
			for (let i = 0; i < side; i++) this.column(toX + i);
			this.version++;
			this.stale = this.anew.length = 0;
			return;
		}
		let left = most;
		while (this.x !== toX && left > 0) {
			const way = Math.sign(toX - this.x);
			this.x += way;
			this.column(way > 0 ? this.x + side - 1 : this.x);
			left -= side;
			this.stale++;
		}
		while (this.z !== toZ && left > 0) {
			const way = Math.sign(toZ - this.z);
			this.z += way;
			this.row(way > 0 ? this.z + side - 1 : this.z);
			left -= side;
			this.stale++;
		}
		if (this.anew.length) left = this.renew(left);
		// Sending costs more than asking, so a few rows go together; they lie far from the eye.
		const there = this.x === toX && this.z === toZ;
		if (this.stale > (there && most === Infinity ? 0 : side / 32)) {
			this.version++;
			this.stale = 0;
		}
	}

	/** Asks about everything around a place a few columns at a time, for a lawn that is not to be seen
	 * yet: whoever lays it goes on drawing meanwhile. */
	*around(x: number, z: number): Generator<void, void> {
		const { side, step } = this.size;
		[this.x, this.z] = [Math.floor(x / step) - side / 2, Math.floor(z / step) - side / 2];
		for (let i = 0; i < side; i++) {
			this.column(this.x + i);
			if (i % 4 === 3) yield;
		}
		this.version++;
	}

	/** Takes over what another window of the same size was told, and stands where that one stood. */
	takes({ look, kind, floor, x, z }: Window): void {
		this.look.set(look);
		this.kind.set(kind);
		this.floor.set(floor);
		[this.x, this.z] = [x, z];
		this.stale = this.anew.length = 0;
		this.version++;
	}

	/** Something else lies in a box from now on: a tile of the ground has come. Its points are asked
	 * again as time allows. */
	again({ minX, minZ, maxX, maxZ }: Box): void {
		const at = (v: number) => Math.floor(v / this.size.step);
		this.anew.push({ i0: at(minX), i1: at(maxX), j: at(minZ), j1: at(maxZ) });
	}

	private renew(most: number): number {
		const { side } = this.size;
		let left = most;
		for (let it = this.anew[0]; it && left > 0; it = this.anew[0]) {
			it.j = Math.max(it.j, this.z);
			if (it.j > Math.min(it.j1, this.z + side - 1)) {
				this.anew.shift();
				// These may lie at one's feet, so they do not wait for others.
				if (!this.anew.length && this.stale) [this.version, this.stale] = [this.version + 1, 0];
				continue;
			}
			const [i0, i1] = [Math.max(it.i0, this.x), Math.min(it.i1, this.x + side - 1)];
			for (let i = i0; i <= i1; i++) this.fill(i, it.j);
			it.j = i1 < i0 ? it.j1 + 1 : it.j + 1;
			left -= Math.max(i1 - i0 + 1, 0);
			if (i1 >= i0) this.stale++;
		}
		return left;
	}

	/** The middle of the window, where it is now. */
	middle(out: { set(x: number, z: number): unknown }): void {
		const { side, step } = this.size;
		out.set((this.x + side / 2) * step, (this.z + side / 2) * step);
	}

	private column(i: number): void {
		for (let j = 0; j < this.size.side; j++) this.fill(i, this.z + j);
	}

	private row(j: number): void {
		for (let i = 0; i < this.size.side; i++) this.fill(this.x + i, j);
	}

	private fill(i: number, j: number): void {
		const { side, step } = this.size;
		const [x, z] = [(i + 0.5) * step, (j + 0.5) * step];
		const g = this.ask(x, z, this.green);
		const at = wrap(j, side) * side + wrap(i, side);
		const { look, kind } = this;
		look[at * 4] = byte((g.edge + REACH) / (2 * REACH));
		look[at * 4 + 1] = byte(g.wear);
		look[at * 4 + 2] = byte(g.damp);
		look[at * 4 + 3] = byte(g.shade);
		kind[at * 4] = byte(g.meadow);
		kind[at * 4 + 1] = byte(g.flowers);
		kind[at * 4 + 2] = byte(g.bank);
		// 0 is not mown; a line has no front and back, so half a turn is all there is.
		kind[at * 4 + 3] = g.mow === null ? 0 : 1 + Math.round((wrap(g.mow, Math.PI) / Math.PI) * 254);
		if (this.height) this.floor[at] = this.height(x, z);
	}

	/** Metres to the border at the nearest point asked, for leaving out squares without grass. */
	at(x: number, z: number): number {
		const { side, step } = this.size;
		const at = wrap(Math.floor(z / step), side) * side + wrap(Math.floor(x / step), side);
		return (this.look[at * 4]! / 255) * 2 * REACH - REACH;
	}
}
