// What the walk has to know of the river. The baked water brings its own gravel and its own banks,
// and cuts everybody else's ground away there: whatever the walk set on it would hang in the air.
// Only grass goes on over the edge of a grown bank, and that stands on the bank as it is drawn.
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { CELLS, LAYERS, TILE, type WaterMeta } from '../../water/file';
import { turfOf } from '../../water/sheet';
import { bankHigh } from '../../water/shore';
import { atWalk, HOME } from './plan';

export type RiverFile = { meta: unknown; arrays: Arrays };

/** Up to this many metres inland for each metre of rise a bank is a wall with a cap on it; from
 * the other one on it is a slope with grass. */
const WALL = 0.08;
const GROWN = 1.1;
/** Metres a wall's cap reaches back into the lawn. */
const CAP = 0.45;
/** Metres the river's turf stands over the ground beside it (water/sheet.ts). */
const LIP = 0.05;
/** Metres a bank's line runs on beyond its edge, there too. */
const REACH = 1.8;
const NONE = -12;

/** Metres beside the walk up to which the middle of a kept tile lies; nobody asks farther out. */
const BESIDE = 96;
const END = HOME.at(-1)![0];

/** The layers of the river the walk asks for, in whole steps as they lie in the file. */
type Told = Record<'edge' | 'bank' | 'level' | 'bed' | 'swing', ArrayLike<number>>;

/** Adds up a layer's steps over all tiles, and keeps those that have a place among the `most`. */
function keep(steps: ArrayLike<number>, slots: Int16Array, most: number): Int16Array | Int32Array {
	let out: Int16Array | Int32Array = new Int16Array(most * CELLS);
	let sum = 0;
	for (let i = 0; i < steps.length; i++) {
		sum += steps[i]!;
		const slot = slots[(i / CELLS) | 0]!;
		if (slot < 0) continue;
		if (sum !== (sum << 16) >> 16 && out instanceof Int16Array) out = Int32Array.from(out);
		out[slot * CELLS + (i % CELLS)] = sum;
	}
	return out;
}

export class River {
	private readonly slots: Int16Array;
	private readonly told: Told;
	private readonly meta: WaterMeta;

	/** Takes what lies along the walk out of the file and lets go of the rest: all the water of the
	 * city is three times as much, and the water itself keeps it already. */
	constructor({ meta, arrays }: RiverFile) {
		this.meta = meta as WaterMeta;
		const { wide, high, minX, minZ } = this.meta;
		this.slots = new Int16Array(wide * high).fill(-1);
		let most = 0;
		const kept = Int16Array.from(arrays.tiles as Uint16Array, (t) => {
			const [x, z] = [(t % wide) + 0.5, Math.floor(t / wide) + 0.5];
			// A tile at the northern end has its middle beyond it.
			if (!atWalk(minX + x * TILE, Math.max(minZ + z * TILE, END), -BESIDE)) return -1;
			this.slots[t] = most;
			return most++;
		});
		this.told = Object.fromEntries(
			(['edge', 'bank', 'level', 'bed', 'swing'] as const).map((name) => [
				name,
				keep(arrays[name]!, kept, most)
			])
		) as unknown as Told;
	}

	private index(c: number, r: number): number {
		const { wide, high } = this.meta;
		const [tc, tr] = [c >> 5, r >> 5];
		if (c < 0 || r < 0 || tc >= wide || tr >= high) return -1;
		const slot = this.slots[tr * wide + tc]!;
		return slot < 0 ? -1 : slot * CELLS + (r & 31) * TILE + (c & 31);
	}

	private say(name: keyof Told, i: number): number {
		return this.told[name][i]! / LAYERS[name];
	}

	/** What the four cells around a place say, weighed by how near they lie. */
	private among(x: number, z: number, say: (i: number, c: number, r: number) => number): number {
		const { minX, minZ } = this.meta;
		const [u, v] = [x - minX - 0.5, z - minZ - 0.5];
		const [c, r] = [Math.floor(u), Math.floor(v)];
		const [f, g] = [u - c, v - r];
		const at = (a: number, b: number) => say(this.index(c + a, r + b), c + a, r + b);
		return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g;
	}

	/** Metres to where the river's own ground begins, positive on it; -12 where no water is near. */
	edge(x: number, z: number): number {
		return this.among(x, z, (i) => {
			const edge = i < 0 ? NONE : this.say('edge', i);
			if (edge <= -11) return edge;
			const bank = this.say('bank', i);
			return edge + (bank < WALL ? CAP : turfOf(bank, this.say('swing', i)));
		});
	}

	/** Metres a grown bank stands over the calm river here; not a number where none is. */
	over(x: number, z: number, land: HeightAt): number {
		const { minX, minZ } = this.meta;
		return this.among(x, z, (i, c, r) => {
			const [edge, bank] = i < 0 ? [NONE, 0] : [this.say('edge', i), this.say('bank', i)];
			if (edge < -2 || edge > 6 || bank < GROWN) return Number.NaN;
			const [mx, mz] = [minX + c + 0.5, minZ + r + 0.5];
			const high = land(mx, mz) + LIP - this.say('level', i);
			// Beside the Isar the turf lies flat behind the edge; elsewhere its line runs on up.
			if (edge < 0 && turfOf(bank, this.say('swing', i)) > 0) return high;
			return Math.max(bankHigh(mx, mz, Math.max(edge, -REACH), high, bank), this.say('bed', i));
		});
	}

	/** The height of the river itself, without its waves. */
	level(x: number, z: number): number {
		return this.among(x, z, (i) => (i < 0 ? 0 : this.say('level', i)));
	}
}
