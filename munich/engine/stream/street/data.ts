// All furniture of the streets as one short list: lamps, signals, benches, bins, bicycles, tables ...
// The bake places them (bake/tiles/street), as whoever builds the whole city does at every opening;
// here is how a phone reads them back, a dozen bytes each, for good and all over the city.
import type { Arrays } from '../../../city/pack';
import { KINDS, type ThingKind } from '../../people/catalog';
import { CELL, type Cell, type Spot, type Stock } from '../../people/drawn';
import { unwound } from '../wire';

export type StreetMeta = {
	/** Pairs of colours; every thing names one. */
	looks: [tint: number, trim: number][];
	/** The parts of the city that clear their place, by the bit they have in `whose`. */
	takers: string[];
};
export type StreetFile = { meta: StreetMeta; arrays: Arrays };
/** The lower bits of `whose` name the places a thing gives way to, the next ones those that bring it,
 * and the last one says that it is taken in for the winter. */
export const BRINGS = 4;
export const SUMMER = 128;
const PLACES = SUMMER - 1;
/** Steps of a full turn. */
export const TURN = 65536 / (Math.PI * 2);
const LAMPS: ReadonlySet<ThingKind> = new Set(['mast', 'candelabra', 'cluster', 'hung']);

export type Standing = Spot & { heading: number; kind: ThingKind; i: number };

export class Street implements Stock {
	readonly kinds: Uint8Array;
	readonly cells: Cell[] = [];
	/** Millimetres from the corner of its square, and over the lowest thing in it. */
	private readonly at: Uint16Array;
	private readonly turn: Uint16Array;
	/** Centimetres. */
	private readonly long: Uint16Array;
	private readonly whose: Uint8Array;
	/** Of each square: its corner in metres and its lowest thing; and which square a thing is in. */
	private readonly corners: Float32Array;
	private there = 0;
	private readonly takers: readonly string[];

	constructor({ meta, arrays }: StreetFile) {
		const { kind, whose, turn, cellAt, cellMany } = arrays;
		this.kinds = kind as Uint8Array;
		this.whose = whose as Uint8Array;
		this.turn = turn as Uint16Array;
		this.at = unwound(arrays.at as Uint8Array, Uint16Array, 3);
		this.long = unwound(arrays.long as Uint8Array, Uint16Array);
		this.takers = meta.takers;
		this.corners = new Float32Array(cellMany!.length * 3);
		let from = 0;
		cellMany!.forEach((many, c) => {
			const [a, b, low] = [cellAt![c * 3]!, cellAt![c * 3 + 1]!, cellAt![c * 3 + 2]!];
			this.corners.set([a * CELL, b * CELL, low / 1000], c * 3);
			this.cells.push({ x: (a + 0.5) * CELL, z: (b + 0.5) * CELL, from, to: (from += many) });
		});
	}

	get count(): number {
		return this.kinds.length;
	}
	/** Bytes the page keeps for all of them. */
	get weight(): number {
		const { kinds, at, turn, long, whose, corners } = this;
		return [kinds, at, turn, long, whose, corners].reduce((n, a) => n + a.byteLength, 0);
	}

	replace(name: string, there: boolean): void {
		const k = this.takers.indexOf(name);
		if (k >= 0) this.there = there ? this.there | (1 << k) : this.there & ~(1 << k);
	}
	/** Whether a thing stands right now, whatever the season. */
	isThere(i: number): boolean {
		const whose = this.whose[i]! & PLACES;
		if (!whose) return true;
		const brings = whose >> BRINGS;
		return !(whose & this.there) && (!brings || !!(brings & this.there));
	}

	private last = 0;
	stands(i: number, winter: boolean, to: Spot): boolean {
		if (!this.isThere(i) || (winter && this.whose[i]! & SUMMER)) return false;
		this.place(i, to);
		return true;
	}
	private place(i: number, to: Spot): void {
		const { at, corners } = this;
		const c = this.cellOf(i) * 3;
		to.x = corners[c]! + at[i * 3]! / 1000;
		to.y = corners[c + 2]! + at[i * 3 + 1]! / 1000;
		to.z = corners[c + 1]! + at[i * 3 + 2]! / 1000;
		to.long = this.long[i]! / 100;
	}
	private cellOf(i: number): number {
		const { cells } = this;
		const known = cells[this.last]!;
		if (i >= known.from && i < known.to) return this.last;
		let [low, high] = [0, cells.length - 1];
		while (low < high) {
			const middle = (low + high) >> 1;
			if (i < cells[middle]!.to) high = middle;
			else low = middle + 1;
		}
		return (this.last = low);
	}

	/** One thing with all that is known of it. */
	thing(i: number): Standing {
		const to = { i, kind: KINDS[this.kinds[i]!]!, heading: this.turn[i]! / TURN };
		const spot = { x: 0, y: 0, z: 0, long: 1 };
		this.place(i, spot);
		return { ...to, ...spot };
	}
	/** All that stands within so many metres. */
	*near(x: number, z: number, reach: number, winter: boolean): Generator<Standing> {
		const spot = { x: 0, y: 0, z: 0, long: 1 };
		for (const cell of this.cells) {
			if (Math.max(Math.abs(cell.x - x), Math.abs(cell.z - z)) > reach + CELL / 2) continue;
			for (let i = cell.from; i < cell.to; i++)
				if (this.stands(i, winter, spot) && Math.hypot(spot.x - x, spot.z - z) < reach)
					yield this.thing(i);
		}
	}
	/** The numbers of all lamps. */
	lamps(): number[] {
		const own = KINDS.map((kind) => LAMPS.has(kind));
		return Array.from(this.kinds.keys()).filter((i) => own[this.kinds[i]!]);
	}
}
