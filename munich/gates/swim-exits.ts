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
/** The widest bank of gravel between the outline of the river and its water, in metres. */
const GRAVEL = 60;
/** Whoever has set out for one way out turns to another only if that takes this share of the time:
 * else one treads water behind a pier, halfway between two banks, and never gets to either. */
const TURNS = 0.6;
export type Exit = { x: number; z: number };
/** The place to head for, and the way out that lies behind it. */
export type Heading = Exit & { exit: Exit };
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

	/** Every few metres along the banks, straight stretches as well: whether one gets out there. */
	private findExits(sheet: Sheet): void {
		const { ringSizes, ringPoints } = sheet.arrays as Record<string, ArrayLike<number>>;
		let first = 0;
		let run = EVERY;
		for (let r = 0; r < ringSizes!.length; first += ringSizes![r++]!)
			for (let i = 0; i < ringSizes![r]!; i++) {
				const at = (k: number) => ringPoints![(first + (k % ringSizes![r]!)) * 2]! / 100;
				const down = (k: number) => ringPoints![(first + (k % ringSizes![r]!)) * 2 + 1]! / 100;
				const [x, z] = [at(i), down(i)];
				const [dx, dz] = [at(i + 1) - x, down(i + 1) - z];
				const long = Math.hypot(dx, dz) || 1;
				for (let d = 0; d < long; d += EVERY) {
					run += Math.min(EVERY, long - d);
					if (run < EVERY) continue;
					const [u, v] = [x + (dx * d) / long, z + (dz * d) / long];
					if (!inLake(u, v) && this.lands(u, v, -dz / long, dx / long)) run = 0;
				}
			}
		for (const l of this.waters.ladders)
			this.keep({ x: l.x + l.outX * 0.6, z: l.z + l.outZ * 0.6 });
	}

	/** Whether one gets out at a place of the outline, or in front of the gravel that lies there. */
	private lands(x: number, z: number, nx: number, nz: number): boolean {
		for (const side of [1, -1])
			for (let far = 0.6; far < GRAVEL; far += 0.9) {
				const [u, v] = [x + nx * side * far, z + nz * side * far];
				// The outline is that of the full river: at low water it first runs over dry gravel.
				if (far > 6 && !this.waters.bed.mine(u, v)) break;
				if (!this.waters.open(u, v)) continue;
				if (this.waters.leaves(u, v, 0)) {
					this.keep({ x: u, z: v });
					return true;
				}
				if (far > 6) break;
			}
		return false;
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
	 * for this place and the river brings one to the way out. `was` is where one was going.
	 */
	wayOut(x: number, z: number, was: Heading | null = null, pace = 0.9): Heading | null {
		if (inLake(x, z)) return this.lakeside(x, z);
		if (!this.exits.length) return null;
		const [fx, fz] = drift(x, z);
		const after = (e: Exit) => meets(e.x - x, e.z - z, fx, fz, pace);
		let best: Exit | null = was?.exit ?? null;
		// Where the river is faster than any way out can be reached, one still makes for the bank.
		let bank: Exit | null = null;
		let [soon, close] = [best ? after(best) * TURNS : Infinity, Infinity];
		for (let k = 0; k < 81; k++) {
			const key = cellOf(x + ((k % 9) - 4) * CELL, z + (Math.floor(k / 9) - 4) * CELL);
			for (const e of this.cells.get(key) ?? []) {
				const t = after(e);
				const far = Math.hypot(e.x - x, e.z - z);
				if (far < close) [bank, close] = [e, far];
				if (t < soon) [best, soon] = [e, t];
			}
		}
		const t = best ? after(best) : Infinity;
		if (best && t < Infinity) return { x: best.x - fx * t, z: best.z - fz * t, exit: best };
		return bank && { ...bank, exit: bank };
	}

	/** The nearest bank of the lake that is no wall of planks. */
	private lakeside(x: number, z: number): Heading {
		let [px, pz] = [x, z];
		for (let k = 0; k < 60 && isWater(px, pz); k++) {
			const [e, s] = [toBank(px + 0.5, pz), toBank(px, pz + 0.5)];
			const own = toBank(px, pz);
			const long = Math.hypot(e - own, s - own) || 1;
			px += ((e - own) / long) * Math.max(-own, 0.5);
			pz += ((s - own) / long) * Math.max(-own, 0.5);
		}
		return { x: px, z: pz, exit: { x: px, z: pz } };
	}
}

/** The current round about: in the lee of a pier the water stands still for two metres, and whoever
 * reckons with that alone is swept off at the next stroke. */
function drift(x: number, z: number): [number, number] {
	let [fx, fz, n] = [0, 0, 0];
	for (let k = 0; k < 7; k++) {
		const [far, turn] = [k ? 3 : 0, (k * Math.PI) / 3];
		const w = waterAt(x + Math.cos(turn) * far, z + Math.sin(turn) * far, 0, here);
		if (w) [fx, fz, n] = [fx + w.flowX, fz + w.flowZ, n + 1];
	}
	return [fx / Math.max(n, 1), fz / Math.max(n, 1)];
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
