// What the page knows of so many squares of water, slot by slot: the lists of a tile as they came,
// none of them copied. Whoever asks (water/cells.ts) does not see that they come and go.
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { Cells, type Known } from '../../water/cells';
import { CELLS, type LayerName, NAMES, type WaterMeta } from '../../water/file';
import { STEPS } from './data';
import type { Layers, Told } from './pour';

/** Metres a second in one step of the picture `flow` (water/sheet.ts, FAST). */
const RUN = 6 / 127;
/** What one number of each layer is worth. */
export const BY: Record<LayerName, number> = {
	...{ level: 1 / STEPS.level, bed: 1 / STEPS.bed, edge: 1 / STEPS.edge },
	...{ flowX: RUN, flowZ: RUN, rough: 1 / 255, stony: 1 / 255 },
	...{ bank: 1 / STEPS.bank, swing: 1 / STEPS.swing }
};

/** The lists of all slots of one layer. The water's height is told from each square's own. */
class Layer {
	readonly lists: (Layers[LayerName] | undefined)[] = [];
	constructor(
		private readonly by: number,
		private readonly base?: Float32Array
	) {}
	at(i: number): number {
		return this.lists[i >> 10]![i & 1023]! * this.by + (this.base?.[i >> 10] ?? 0);
	}
}

export class Lists extends Cells {
	readonly fields: Record<LayerName, Layer>;
	private readonly levels: Float32Array;

	/** `rings`: the outlines of all water. */
	constructor(
		meta: WaterMeta,
		rings: Arrays,
		height: HeightAt,
		readonly room: number
	) {
		const levels = new Float32Array(room);
		const fields = Object.fromEntries(
			NAMES.map((name) => [name, new Layer(BY[name], name === 'level' ? levels : undefined)])
		) as Record<LayerName, Layer>;
		const known = NAMES.map((name) => [name, { steps: fields[name], by: 1 }]);
		super(meta, rings, height, new Uint16Array(room), Object.fromEntries(known) as Known);
		[this.fields, this.levels] = [fields, levels];
	}

	/** One square of those that came lies in a slot from now on. */
	private put(slot: number, { at, base, layers }: Told, k: number): void {
		this.tiles[slot] = at[k]!;
		this.levels[slot] = base[k]!;
		for (const name of NAMES)
			this.fields[name].lists[slot] = layers[name].subarray(k * CELLS, (k + 1) * CELLS);
		this.slots[at[k]!] = slot;
	}
	private take(slot: number): void {
		const place = this.tiles[slot]!;
		if (this.slots[place] === slot) this.slots[place] = -1;
		for (const name of NAMES) this.fields[name].lists[slot] = undefined;
	}

	/** Tiles that come and go: each gets the slots it needs. */
	private readonly held = new Map<string, number[]>();
	private free: number[] = [];
	private used = 0;
	add(id: string, told: Told): void {
		const slots = Array.from(told.at, () => this.free.pop() ?? this.used++);
		if (this.used > this.room)
			throw new Error(`the page has no room for ${told.at.length} squares`);
		slots.forEach((slot, k) => void this.put(slot, told, k));
		this.held.set(id, slots);
		this.changes++;
	}
	delete(id: string): void {
		const slots = this.held.get(id) ?? [];
		for (const slot of slots) this.take(slot);
		this.free.push(...slots);
		if (this.held.delete(id)) this.changes++;
	}
	/** Squares that are known right now. */
	get many(): number {
		return this.used - this.free.length;
	}
}
