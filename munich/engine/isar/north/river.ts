// What the walk has to know of the river. The baked water brings its own gravel and its own banks,
// and cuts everybody else's ground away there: whatever the walk set on it would hang in the air.
// Only grass goes on over the edge of a grown bank, and that stands on the bank as it is drawn.
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { CELLS, LAYERS, TILE, unsqueeze, type WaterMeta } from '../../water/file';
import { turfOf } from '../../water/sheet';
import { bankHigh } from '../../water/shore';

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

export class River {
	private readonly slots: Int16Array;
	private readonly edges: Float32Array;
	private readonly banks: Float32Array;
	private readonly levels: Float32Array;
	private readonly beds: Float32Array;
	private readonly swings: Float32Array;

	constructor(private readonly file: RiverFile) {
		const { arrays } = file;
		const layer = (name: 'edge' | 'bank' | 'level' | 'bed' | 'swing') =>
			unsqueeze(arrays[name] as Int16Array, LAYERS[name]);
		[this.edges, this.banks] = [layer('edge'), layer('bank')];
		[this.levels, this.beds] = [layer('level'), layer('bed')];
		this.swings = layer('swing');
		const { wide, high } = file.meta as WaterMeta;
		this.slots = new Int16Array(wide * high).fill(-1);
		(arrays.tiles as Uint16Array).forEach((t, i) => (this.slots[t] = i));
	}

	private index(c: number, r: number): number {
		const { wide, high } = this.file.meta as WaterMeta;
		const [tc, tr] = [c >> 5, r >> 5];
		if (c < 0 || r < 0 || tc >= wide || tr >= high) return -1;
		const slot = this.slots[tr * wide + tc]!;
		return slot < 0 ? -1 : slot * CELLS + (r & 31) * TILE + (c & 31);
	}

	/** What the four cells around a place say, weighed by how near they lie. */
	private among(x: number, z: number, say: (i: number, c: number, r: number) => number): number {
		const { minX, minZ } = this.file.meta as WaterMeta;
		const [u, v] = [x - minX - 0.5, z - minZ - 0.5];
		const [c, r] = [Math.floor(u), Math.floor(v)];
		const [f, g] = [u - c, v - r];
		const at = (a: number, b: number) => say(this.index(c + a, r + b), c + a, r + b);
		return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g;
	}

	/** Metres to where the river's own ground begins, positive on it; -12 where no water is near. */
	edge(x: number, z: number): number {
		return this.among(x, z, (i) => {
			const edge = i < 0 ? NONE : this.edges[i]!;
			if (edge <= -11) return edge;
			const bank = this.banks[i]!;
			return edge + (bank < WALL ? CAP : turfOf(bank, this.swings[i]!));
		});
	}

	/** Metres a grown bank stands over the calm river here; not a number where none is. */
	over(x: number, z: number, land: HeightAt): number {
		const { minX, minZ } = this.file.meta as WaterMeta;
		return this.among(x, z, (i, c, r) => {
			const [edge, bank] = i < 0 ? [NONE, 0] : [this.edges[i]!, this.banks[i]!];
			if (edge < -2 || edge > 6 || bank < GROWN) return Number.NaN;
			const [mx, mz] = [minX + c + 0.5, minZ + r + 0.5];
			const high = land(mx, mz) + LIP - this.levels[i]!;
			// Beside the Isar the turf lies flat behind the edge; elsewhere its line runs on up.
			if (edge < 0 && turfOf(bank, this.swings[i]!) > 0) return high;
			return Math.max(bankHigh(mx, mz, Math.max(edge, -REACH), high, bank), this.beds[i]!);
		});
	}

	/** The height of the river itself, without its waves. */
	level(x: number, z: number): number {
		return this.among(x, z, (i) => (i < 0 ? 0 : this.levels[i]!));
	}
}
