// Every place at the banks where one gets out of the river, and which of them to swim for: what the
// gates' swimmers know. The nearest one down the river, reckoned with the current.
import type { Waters } from '../engine/guest/swim/waters';
import { isWater, toBank } from '../engine/lake/place';
import { inLake } from '../engine/lake/seam';
import type { Sheet } from '../engine/water/sheet';
import { still, waterAt } from '../engine/water/surface';

/** Metres of the grid in which ways out are kept, and between two of them along a bank. */
const CELL = 40;
const EVERY = 7;
export type Exit = { x: number; z: number };
const here = still();

export class Exits {
	private found: Exit[] | null = null;
	private readonly cells = new Map<number, Exit[]>();

	constructor(private readonly waters: Waters) {}

	/** Every way out of the river: only whoever asks for the whole of it pays for it. */
	get exits(): readonly Exit[] {
		if (!this.found) {
			this.found = [];
			if (this.waters.bed.sheet) this.findExits(this.waters.bed.sheet);
		}
		return this.found;
	}

	/** Every few metres along the banks: whether one gets out there. */
	private findExits(sheet: Sheet): void {
		const { ringSizes, ringPoints } = sheet.arrays as Record<string, ArrayLike<number>>;
		let first = 0;
		let run = EVERY;
		for (let r = 0; r < ringSizes!.length; first += ringSizes![r++]!)
			for (let i = 0; i < ringSizes![r]!; i++) {
				const [x, z] = [
					ringPoints![(first + i) * 2]! / 100,
					ringPoints![(first + i) * 2 + 1]! / 100
				];
				const n = (first + ((i + 1) % ringSizes![r]!)) * 2;
				const [dx, dz] = [ringPoints![n]! / 100 - x, ringPoints![n + 1]! / 100 - z];
				const long = Math.hypot(dx, dz) || 1;
				run += long;
				if (run < EVERY || inLake(x, z)) continue;
				for (const side of [1, -1])
					for (const far of [0.6, 1.5, 3, 6]) {
						const [u, v] = [x - (dz / long) * side * far, z + (dx / long) * side * far];
						if (!this.waters.open(u, v) || !this.waters.leaves(u, v, 0)) continue;
						this.keep({ x: u, z: v });
						run = 0;
						break;
					}
			}
		for (const l of this.waters.ladders)
			this.keep({ x: l.x + l.outX * 0.6, z: l.z + l.outZ * 0.6 });
	}

	private keep(exit: Exit): void {
		this.found!.push(exit);
		const key = cellOf(exit.x, exit.z);
		const list = this.cells.get(key);
		if (list) list.push(exit);
		else this.cells.set(key, [exit]);
	}

	/**
	 * Where to swim from here to get out soonest at `pace`, with the drift already taken off: head
	 * for this place and the river brings one to the way out.
	 */
	wayOut(x: number, z: number, pace = 0.9): Exit | null {
		if (inLake(x, z)) return this.lakeside(x, z);
		if (!this.exits.length) return null;
		const w = waterAt(x, z, 0, here);
		const [fx, fz] = w ? [w.flowX, w.flowZ] : [0, 0];
		let best: Exit | null = null;
		// Where the river is faster than any way out can be reached, one still makes for the bank.
		let bank: Exit | null = null;
		let [soon, close] = [Infinity, Infinity];
		for (let k = 0; k < 81; k++) {
			const key = cellOf(x + ((k % 9) - 4) * CELL, z + (Math.floor(k / 9) - 4) * CELL);
			for (const e of this.cells.get(key) ?? []) {
				const t = meets(e.x - x, e.z - z, fx, fz, pace);
				const far = Math.hypot(e.x - x, e.z - z);
				if (far < close) [bank, close] = [e, far];
				if (t >= soon) continue;
				soon = t;
				best = { x: e.x - fx * t, z: e.z - fz * t };
			}
		}
		return best ?? bank;
	}

	/** The nearest bank of the lake that is no wall of planks. */
	private lakeside(x: number, z: number): Exit {
		let [px, pz] = [x, z];
		for (let k = 0; k < 60 && isWater(px, pz); k++) {
			const [e, s] = [toBank(px + 0.5, pz), toBank(px, pz + 0.5)];
			const own = toBank(px, pz);
			const long = Math.hypot(e - own, s - own) || 1;
			px += ((e - own) / long) * Math.max(-own, 0.5);
			pz += ((s - own) / long) * Math.max(-own, 0.5);
		}
		return { x: px, z: pz };
	}
}

const cellOf = (x: number, z: number): number =>
	Math.floor(x / CELL + 500) * 1000 + Math.floor(z / CELL + 500);

/** Seconds until somebody who swims at `v` in a stream reaches a place `d` away; never in vain. */
function meets(dx: number, dz: number, fx: number, fz: number, v: number): number {
	const a = fx * fx + fz * fz - v * v;
	const b = -2 * (dx * fx + dz * fz);
	const c = dx * dx + dz * dz;
	if (c < 0.01) return 0;
	if (Math.abs(a) < 1e-4) return b < 0 ? -c / b : Infinity;
	const root = b * b - 4 * a * c;
	if (root < 0) return Infinity;
	const [t0, t1] = [(-b - Math.sqrt(root)) / (2 * a), (-b + Math.sqrt(root)) / (2 * a)];
	const [low, high] = [Math.min(t0, t1), Math.max(t0, t1)];
	return low > 0 ? low : high > 0 ? high : Infinity;
}
