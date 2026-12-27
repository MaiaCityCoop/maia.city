// The baked water unpacked: what any place of it knows, read between four cells, for boats and
// swimmers; and the same numbers as two textures for the card. The slopes of the banks are added
// here and not in the bake, because they start at the ground's height, which others may improve.
import {
	ClampToEdgeWrapping,
	DataTexture,
	DataUtils,
	HalfFloatType,
	LinearFilter,
	NearestFilter,
	RGBAFormat,
	FloatType
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { Folded } from '../folded';
import {
	CELLS,
	type Fields,
	type LayerName,
	NAMES,
	readFields,
	TILE,
	type WaterMeta
} from './file';
import { shoresOf } from '../isar/shore';
import { bankHigh, frayGravel, layStone, WORN, wornAt } from './shore';
import { once } from '../render/once';

/** A tile on the card has one cell of its neighbours all around, so blending never shows a seam. */
export const PAD = TILE + 2;
export const ACROSS = 60;
/** The fastest water the texture can tell, metres a second. */
export const FAST = 6;
/** Metres a bank's turf stands over the ground beside it: lower, and one could look in under the
 * lawn and see the sky. */
const LIP = 0.05;
/** Metres a bank's slope is carried on beyond the outline. */
const REACH = 1.8;

/** Metres a gentle bank's turf is drawn on inland. The map's land ends up to this far before the
 * river's own outline, and in between one saw a strip of the map's water in the lawn. */
const TURF = 0.6;
/** The same for a bank of so many metres inland for each metre of rise; none on a steep one, and
 * none on brooks, where paths run close by. `swing` is above a half on the Isar alone. */
export const turfOf = (bank: number, swing: number): number =>
	swing > 0.5 ? TURF * clamp((bank - 0.9) / 0.2, 0, 1) : 0;

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

/** What the last read() found. */
export type Cell = {
	level: number;
	bed: number;
	edge: number;
	swing: number;
	flowX: number;
	flowZ: number;
	rough: number;
};

/** Numbers told in steps of `by`, half as long as they were, and folded where many are the same. */
type Short = { steps: Folded | Float32Array; by: number };
type Known = Record<LayerName, Short>;

function short(from: Float32Array): Short {
	let most = 1e-6;
	for (let i = 0; i < from.length; i++) most = Math.max(most, Math.abs(from[i]!));
	const by = most / 32767;
	const steps = new Int16Array(from.length);
	for (let i = 0; i < from.length; i++) steps[i] = Math.round(from[i]! / by);
	return { steps: new Folded(steps), by };
}

export class Sheet {
	/** For whoever builds from them; empty once the water stands. */
	readonly fields: Fields;
	private known: Known;
	readonly tiles: Uint16Array;
	/** Which tile lies at a place of the frame, or -1. */
	readonly slots: Int16Array;
	/** The level each tile's own numbers are told from. */
	readonly bases: Float32Array;
	readonly here: Cell = {
		level: 0,
		bed: 0,
		edge: 0,
		swing: 0,
		flowX: 0,
		flowZ: 0,
		rough: 0
	};

	constructor(
		readonly meta: WaterMeta,
		readonly arrays: Arrays,
		readonly height: HeightAt,
		/** Nobody else will read the file's steps after this. */
		last = false
	) {
		this.fields = readFields(arrays, last);
		this.known = Object.fromEntries(
			NAMES.map((name) => [name, { steps: this.fields[name], by: 1 } as Short])
		) as Known;
		this.tiles = arrays.tiles as Uint16Array;
		this.slots = new Int16Array(meta.wide * meta.high).fill(-1);
		this.tiles.forEach((t, i) => (this.slots[t] = i));
		layStone(this);
		shoresOf(this);
		frayGravel(this);
		this.fillLand();
		this.raiseBanks();
		this.bases = Float32Array.from(
			this.tiles,
			(_, slot) => this.fields.level[slot * CELLS + CELLS / 2 + TILE / 2]!
		);
	}

	/** The card has its pictures and everything along the banks stands: from now on the water is only
	 * asked, and answers from a quarter of the memory, to a millimetre. */
	rest(): void {
		for (const name of NAMES) {
			if (name !== 'stony') this.known[name] = short(this.fields[name]);
			this.fields[name] = new Float32Array(0);
		}
		this.known.stony = { steps: this.fields.stony, by: 1 };
	}

	/** West and north corner of a tile. */
	corner(slot: number): [number, number] {
		const { wide, minX, minZ } = this.meta;
		const t = this.tiles[slot]!;
		return [minX + (t % wide) * TILE, minZ + Math.floor(t / wide) * TILE];
	}

	/** The list's place of a cell given by column and row of the whole frame, or -1. */
	index(c: number, r: number): number {
		const { wide, high } = this.meta;
		const [tc, tr] = [c >> 5, r >> 5];
		if (c < 0 || r < 0 || tc >= wide || tr >= high) return -1;
		const slot = this.slots[tr * wide + tc]!;
		return slot < 0 ? -1 : slot * CELLS + (r & 31) * TILE + (c & 31);
	}

	/** Reads a place between its four nearest cells into `here`; false where no water is near. */
	read(x: number, z: number): boolean {
		const u = x - this.meta.minX - 0.5;
		const v = z - this.meta.minZ - 0.5;
		const c = Math.floor(u);
		const r = Math.floor(v);
		const fu = u - c;
		const fv = v - r;
		const { here } = this;
		const { level, bed, edge, swing, flowX, flowZ, rough } = this.known;
		here.level = here.bed = here.edge = here.swing = here.flowX = here.flowZ = here.rough = 0;
		let all = 0;
		for (let k = 0; k < 4; k++) {
			const i = this.index(c + (k & 1), r + (k >> 1));
			if (i < 0 || edge.steps.at(i)! * edge.by <= -11) continue;
			const w = (k & 1 ? fu : 1 - fu) * (k >> 1 ? fv : 1 - fv);
			all += w;
			here.level += level.steps.at(i)! * w;
			here.bed += bed.steps.at(i)! * w;
			here.edge += edge.steps.at(i)! * w;
			here.swing += swing.steps.at(i)! * w;
			here.flowX += flowX.steps.at(i)! * w;
			here.flowZ += flowZ.steps.at(i)! * w;
			here.rough += rough.steps.at(i)! * w;
		}
		if (all < 0.02) return false;
		here.level *= level.by / all;
		here.bed *= bed.by / all;
		here.edge *= edge.by / all;
		here.swing *= swing.by / all;
		here.flowX *= flowX.by / all;
		here.flowZ *= flowZ.by / all;
		here.rough *= rough.by / all;
		return true;
	}

	/** Metres inland for each metre of rise at the nearest cell; 0 is a wall. */
	bankOf(x: number, z: number): number {
		const i = this.index(Math.floor(x - this.meta.minX), Math.floor(z - this.meta.minZ));
		const { steps, by } = this.known.bank;
		return i < 0 ? 1 : steps.at(i)! * by;
	}

	/** Land cells take what the nearest water cell of their tile knows, so slopes fade out sanely. */
	private fillLand(): void {
		const { fields } = this;
		const names = ['level', 'bed', 'bank', 'stony', 'swing'] as const;
		for (let slot = 0; slot < this.tiles.length; slot++) {
			const at = slot * CELLS;
			const from = new Int32Array(CELLS).fill(-1);
			let left = 0;
			for (let i = 0; i < CELLS; i++)
				if (fields.edge[at + i]! > -11) from[i] = i;
				else left++;
			while (left > 0) {
				const before = left;
				const old = from.slice();
				for (let i = 0; i < CELLS; i++) {
					if (old[i]! >= 0) continue;
					const c = i % TILE;
					const n =
						c > 0 && old[i - 1]! >= 0
							? old[i - 1]!
							: c < TILE - 1 && old[i + 1]! >= 0
								? old[i + 1]!
								: i >= TILE && old[i - TILE]! >= 0
									? old[i - TILE]!
									: (old[i + TILE] ?? -1);
					if (n < 0) continue;
					from[i] = n;
					left--;
				}
				if (left === before) break;
			}
			for (const name of names)
				for (let i = 0; i < CELLS; i++)
					if (from[i]! >= 0) fields[name][at + i] = fields[name][at + from[i]!]!;
		}
	}

	private raiseBanks(): void {
		const { bed, bank, edge, level, stony, swing } = this.fields;
		for (let slot = 0; slot < this.tiles.length; slot++) {
			const [x0, z0] = this.corner(slot);
			for (let k = 0; k < CELLS; k++) {
				const i = slot * CELLS + k;
				if (bank[i]! < 0.08 || edge[i]! > 11 || edge[i]! < -11) continue;
				const [x, z] = [x0 + (k % TILE) + 0.5, z0 + Math.floor(k / TILE) + 0.5];
				// Its line runs on past the outline, or the grid would cut the corner there and leave
				// a slit under the turf. The shader stops drawing it where the lawn begins.
				const high = this.height(x, z) + LIP - level[i]!;
				const out = Math.max(edge[i]!, -REACH);
				// Where the turf goes on inland it lies flat there; a steep bank runs on up its line.
				const lawn = out < 0 ? turfOf(bank[i]!, swing[i]!) / TURF : 0;
				let up = bankHigh(x, z, out, high, bank[i]!) * (1 - lawn) + high * lawn;
				if (up < 0) up *= 0.45;
				if (up <= bed[i]!) continue;
				bed[i] = up;
				const grass = clamp((up - 0.12) / 0.4, 0, 1);
				stony[i] = Math.min(stony[i]!, 0.5 + (WORN * wornAt(x, z) - 0.5) * grass);
			}
		}
	}

	/**
	 * Two pictures of all tiles: flow, roughness, stone; and level, bed, edge, swing. Places that
	 * `drawn` says no to are land to the card, while read() goes on knowing them.
	 */
	textures(drawn?: (x: number, z: number) => boolean): {
		flow: DataTexture;
		bed: DataTexture;
		index: DataTexture;
	} {
		const count = this.tiles.length;
		const [w, h] = [ACROSS * PAD, Math.ceil(count / ACROSS) * PAD];
		const flow = new Uint8Array(w * h * 4);
		const bed = new Uint16Array(w * h * 4);
		const { bases } = this;
		const f = this.fields;
		const half = DataUtils.toHalfFloat;
		for (let slot = 0; slot < count; slot++) {
			const t = this.tiles[slot]!;
			const [c0, r0] = [(t % this.meta.wide) * TILE, Math.floor(t / this.meta.wide) * TILE];
			const base = bases[slot]!;
			const [x0, z0] = this.corner(slot);
			const [u0, v0] = [(slot % ACROSS) * PAD, Math.floor(slot / ACROSS) * PAD];
			for (let r = -1; r <= TILE; r++)
				for (let c = -1; c <= TILE; c++) {
					const own = r >= 0 && c >= 0 && r < TILE && c < TILE;
					let i = own ? slot * CELLS + r * TILE + c : this.index(c0 + c, r0 + r);
					// Beyond the last tile the edge cell goes on.
					if (i < 0) i = slot * CELLS + clamp(r, 0, TILE - 1) * TILE + clamp(c, 0, TILE - 1);
					const o = ((v0 + r + 1) * w + u0 + c + 1) * 4;
					flow[o] = clamp(Math.round((f.flowX[i]! / FAST) * 127 + 128), 0, 255);
					flow[o + 1] = clamp(Math.round((f.flowZ[i]! / FAST) * 127 + 128), 0, 255);
					flow[o + 2] = clamp(Math.round(f.rough[i]! * 255), 0, 255);
					flow[o + 3] = clamp(Math.round(f.stony[i]! * 255), 0, 255);
					bed[o] = half(f.level[i]! - base);
					bed[o + 1] = half(f.bed[i]!);
					const shown = !drawn || drawn(x0 + c + 0.5, z0 + r + 0.5);
					bed[o + 2] = half(shown ? f.edge[i]! + turfOf(f.bank[i]!, f.swing[i]!) : -12);
					bed[o + 3] = half(f.swing[i]!);
				}
		}
		const index = new Float32Array(this.slots.length * 4);
		this.slots.forEach((s, i) => index.set([s, s < 0 ? 0 : bases[s]!, 0, 0], i * 4));
		const { wide, high } = this.meta;
		return {
			flow: smooth(new DataTexture(flow, w, h, RGBAFormat)),
			bed: smooth(new DataTexture(bed, w, h, RGBAFormat, HalfFloatType)),
			index: exact(new DataTexture(index, wide, high, RGBAFormat, FloatType))
		};
	}
}

function smooth(t: DataTexture): DataTexture {
	t.minFilter = t.magFilter = LinearFilter;
	t.wrapS = t.wrapT = ClampToEdgeWrapping;
	t.generateMipmaps = false;
	t.needsUpdate = true;
	return once(t);
}
function exact(t: DataTexture): DataTexture {
	t.minFilter = t.magFilter = NearestFilter;
	t.needsUpdate = true;
	return t;
}
