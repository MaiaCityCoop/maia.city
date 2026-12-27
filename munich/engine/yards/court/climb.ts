// Ivy and wild wine on the back walls: a dark ground of old leaves close to the plaster, one layer
// of leaves over it, and shoots that stand out into the light. Thick stems carry it from the floor.
import type { V3 } from '../../lake/seehaus/mould';
import { SKIN } from './heap';
import type { Wall } from './region';
import type { Site } from './site';
import { beforeOthers, covers, gapsOf, onWall, sunk } from './onwall';

/** One layer: metres between two cards, half a card's size, out from the wall, and how light. */
export type Layer = {
	step: number;
	size: readonly [least: number, more: number];
	out: readonly [least: number, more: number];
	tone: number;
	/** Share of the places that get a card where the plant is thick, and how thick it must be. */
	share: number;
	from: number;
};
export const LAYERS: readonly Layer[] = [
	{ step: 0.27, size: [0.24, 0.05], out: [0.02, 0.03], tone: 0.6, share: 1, from: 0.12 },
	{ step: 0.2, size: [0.15, 0.05], out: [0.05, 0.1], tone: 1, share: 0.95, from: 0 },
	{ step: 0.23, size: [0.12, 0.05], out: [0.1, 0.3], tone: 1.45, share: 0.85, from: 0.4 }
];

/** Metres of one square of the wall, and what a metre up, across and down costs a shoot. */
const FINE = 0.2;
const WAYS = [
	[0, 1, 1],
	[-1, 1, 1.5],
	[1, 1, 1.5],
	[-1, 0, 1.6],
	[1, 0, 1.6],
	[0, -1, 2.2]
] as const;

type Bed = { a: number; b: number; foot: number; tall: number; middle: number; seed: number };
/** How a plant has spread over its wall: from its foot, round every window, as far as it is old. */
class Spread {
	private readonly wide: number;
	private readonly high: number;
	private readonly from: Int32Array;
	private readonly cost: Float32Array;
	/** The squares it has reached, the nearest first. */
	readonly order: number[] = [];

	constructor(
		private readonly bed: Bed,
		blocked: (u: number, y: number) => boolean
	) {
		const { a, b, foot, tall, middle } = bed;
		[this.wide, this.high] = [Math.ceil((b - a) / FINE), Math.ceil((tall + 1) / FINE)];
		this.from = new Int32Array(this.wide * this.high).fill(-1);
		this.cost = new Float32Array(this.wide * this.high).fill(Number.POSITIVE_INFINITY);
		const stem = Math.min(Math.max(Math.floor((middle - a) / FINE), 0), this.wide - 1);
		// Sorted by cost as it grows: one list for every tenth of a square.
		const next: number[][] = [];
		const put = (k: number, by: number, cost: number) => {
			if (cost >= this.cost[k]! || cost * FINE > tall) return;
			this.cost[k] = cost;
			this.from[k] = by;
			const at = Math.floor(cost * 10);
			next[at] ??= [];
			next[at].push(k);
		};
		for (const k of [stem - 1, stem, stem + 1])
			if (k >= 0 && k < this.wide && !blocked(...this.place(k))) put(k, k, 0);
		const done = new Uint8Array(this.wide * this.high);
		for (let at = 0; at < next.length; at++)
			for (const k of next[at] ?? []) {
				if (done[k]) continue;
				done[k] = 1;
				this.order.push(k);
				const [i, j] = [k % this.wide, Math.floor(k / this.wide)];
				for (const [di, dj, more] of WAYS) {
					const [p, q] = [i + di, j + dj];
					if (p < 0 || q < 0 || p >= this.wide || q >= this.high) continue;
					const to = q * this.wide + p;
					const [u, y] = this.place(to);
					if (!blocked(u, y))
						put(to, k, this.cost[k]! + more * (1.05 + 0.4 * this.wave(u, y - foot)));
				}
			}
	}
	place(k: number): [u: number, y: number] {
		return [
			this.bed.a + ((k % this.wide) + 0.5) * FINE,
			this.bed.foot + (Math.floor(k / this.wide) + 0.5) * FINE
		];
	}
	private wave(u: number, y: number): number {
		const s = this.bed.seed * 40;
		return (
			0.5 * Math.sin(u * 1.7 + s + Math.sin(y * 0.9)) +
			0.3 * Math.sin(u * 4.3 + y * 2.9 + s * 2) +
			0.2 * Math.sin(y * 7.1 - u * 5.3 + s)
		);
	}
	/** How thick it is at a place: 0 where it has not come, thin at its young edge, 1 near its foot. */
	thick(u: number, y: number): number {
		const [i, j] = [Math.floor((u - this.bed.a) / FINE), Math.floor((y - this.bed.foot) / FINE)];
		if (i < 0 || j < 0 || i >= this.wide || j >= this.high) return 0;
		const left = 1 - (this.cost[j * this.wide + i]! * FINE) / this.bed.tall;
		return Math.min(Math.max(left * 4 + 0.45 * this.wave(u * 1.9, y * 1.7), 0), 1) * +(left > 0);
	}
	/** Whether the plant comes out of the ground here. */
	isRoot(k: number): boolean {
		return this.from[k] === k;
	}
	/** Back from a square to the foot, or to a stem that is there already. */
	back(k: number, there: Set<number>): number[] {
		const line = [k];
		for (let at = k; !there.has(at) && this.from[at] !== at; ) {
			there.add(at);
			at = this.from[at]!;
			line.push(at);
		}
		return line.reverse();
	}
}

/** Ivy keeps its leaves, wild wine turns red and drops them; its bare stems stay on the wall. */
export function climbers(s: Site, w: Wall): void {
	const kind = s.next() < 0.45 ? 'ivy' : 'wine';
	const [a, b] = [w.from, w.from + w.s.length];
	const middle = a + (0.12 + 0.76 * s.next()) * (b - a);
	const tall = Math.min((w.h.eaves - w.h.bottom) * (0.45 + 0.7 * s.next()), 15);
	const gaps = gapsOf(s, w);
	const bed: Bed = { a, b, foot: sunk(s, w, middle), tall, middle, seed: s.mix.seed };
	const beside = beforeOthers(s, w);
	const spread = new Spread(bed, (u, y) => covers(gaps, u, y, 0.04) || beside(u, y));
	/** The size a card may have at a place: none hangs over a window, a door or round a corner. */
	const fits = (u: number, y: number, size: number) => {
		if (beside(u, y)) return 0;
		const free = (r: number) => u - r > a && u + r < b && !covers(gaps, u, y, r * 0.85);
		return [1, 0.65, 0.42].map((k) => k * size).find(free) ?? 0;
	};
	const area = [a, b, bed.foot, bed.foot + tall + 1] as const;
	const n: V3 = [w.n[0], 0, w.n[1]];
	const plant = { fits, thick: (u: number, y: number) => spread.thick(u, y) };
	for (const layer of LAYERS) s.leaves.climb(onWall(w), n, kind, area, layer, plant);
	stems(s, w, spread);
}

/** A few old stems as thick as a wrist from the floor, and thinner ones that branch off them. */
function stems(s: Site, w: Wall, spread: Spread): void {
	const at = onWall(w);
	const h = s.solid.of(SKIN.bark, 0x55473a);
	const { order } = spread;
	const there = new Set<number>();
	const count = Math.min(Math.round(order.length / 45) + 3, 34);
	for (let k = 0; k < count; k++) {
		// The first ones go far, the others wherever.
		const far = k < 3 ? 0.8 + 0.18 * s.next() : 0.15 + 0.8 * s.next();
		const line = spread.back(order[Math.floor(order.length * far)] ?? 0, there);
		if (line.length < 4) continue;
		// Only what comes out of the ground begins below it; a branch begins on its stem.
		const root = spread.isRoot(line[0]!) ? 0.2 : 0;
		const points = line
			.filter((_, i) => i % 2 === 0 || i === line.length - 1)
			.map((q, i) => {
				const [u, y] = spread.place(q);
				const off = i === 0 ? 0 : 0.09;
				const out = (k < 3 ? 0.045 : 0.025) + 0.02 * s.next();
				return at(u + (s.next() - 0.5) * off, y - (i ? 0 : root), out);
			});
		const thick = Math.min(0.012 + 0.0011 * line.length, 0.045) * (k < 3 ? 1.2 : 0.8);
		h.tube(
			points,
			points.map((_, i) => Math.max(thick * (1 - (0.85 * i) / points.length), 0.005)),
			k < 3 ? 6 : 4
		);
	}
}
