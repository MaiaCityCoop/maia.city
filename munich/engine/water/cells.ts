// What any place of the water knows, read between its four nearest cells, for boats, swimmers and
// whoever stands at the shore. Whose numbers they are - the whole city's (sheet.ts) or those of the
// tiles around the eye (stream/water) - nobody has to know.
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { CELLS, type LayerName, TILE, type WaterMeta } from './file';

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

/** Numbers told in steps of `by`. */
export type Short = { steps: { at(i: number): number | undefined }; by: number };
export type Known = Record<LayerName, Short>;

export class Cells {
	/** Which tile lies at a place of the frame, or -1. */
	readonly slots: Int16Array;
	readonly here: Cell = {
		level: 0,
		bed: 0,
		edge: 0,
		swing: 0,
		flowX: 0,
		flowZ: 0,
		rough: 0
	};

	/** Counts up whenever other squares are known than before; the whole city's never change. */
	changes = 0;

	constructor(
		readonly meta: WaterMeta,
		/** At least the outlines of all water, `ringSizes` and `ringPoints`. */
		readonly arrays: Arrays,
		readonly height: HeightAt,
		/** Where in the frame each tile lies. */
		readonly tiles: Uint16Array,
		protected known: Known
	) {
		this.slots = new Int16Array(meta.wide * meta.high).fill(-1);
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

	/** Whether anything is known of the square around a place. */
	holds(x: number, z: number): boolean {
		return this.index(Math.floor(x - this.meta.minX), Math.floor(z - this.meta.minZ)) >= 0;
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
}
