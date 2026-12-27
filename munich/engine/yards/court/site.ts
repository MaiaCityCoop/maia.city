// The place while it is being furnished: what already stands where, and whether something more may.
// Nothing ever stands on a way from a gateway to the middle, in a tree or in another thing.
import type { HeightAt } from '../../../city/height';
import type { V3 } from '../../lake/seehaus/mould';
import type { Seat } from '../life/guests';
import { Clearway } from './clearway';
import { Heap } from './heap';
import { put } from './kit';
import { Leaves } from './leaves';
import { type Mix, pick } from './mix';
import { cellAt, isOpen, kindOf, type Region, type Wall } from './region';

/** A thing on the floor as a turned box: half its length along x, half its depth along z. */
export type Rect = {
	x: number;
	z: number;
	turn: number;
	hx: number;
	hz: number;
	tall: number;
	/** Carried indoors for the winter. */
	warm?: true;
	/** What it is, where a gate wants to know. */
	what?: 'carpet' | 'post' | 'workshop';
};
/** A lamp of a yard: where it hangs, how high over the floor, and how strong. */
export type LampAt = { x: number; y: number; z: number; over: number; power: number };
/** What the map has there already. */
export type Known = {
	trees: readonly { x: number; z: number; r: number }[];
	sheds: readonly Rect[];
};

/** A point in a thing's own measure. */
export function within(r: Rect, x: number, z: number, room = 0): boolean {
	const [dx, dz] = [x - r.x, z - r.z];
	const [c, s] = [Math.cos(r.turn), Math.sin(r.turn)];
	return Math.abs(dx * c - dz * s) < r.hx + room && Math.abs(dx * s + dz * c) < r.hz + room;
}
/** From a thing's own measure to the city's. */
export const outOf = (
	r: Pick<Rect, 'x' | 'z' | 'turn'>,
	u: number,
	v: number
): [number, number] => {
	const [c, s] = [Math.cos(r.turn), Math.sin(r.turn)];
	return [r.x + u * c + v * s, r.z - u * s + v * c];
};

/** Metres left to walk before a thing at a wall, and round one that stands in the open. */
const [WALK, OPEN] = [1.5, 0.7] as const;
const DRIVEN = /^(road|lane|gutter|paint|redlane|basin|pool|rim|river|pond|cycle|rail)$/;

export class Site {
	readonly solid = new Heap();
	readonly leaves: Leaves;
	readonly rects: Rect[] = [];
	/** Places before doors that stay free, though one may walk there. */
	readonly kept: Rect[] = [];
	readonly lamps: LampAt[] = [];
	/** Chairs at tables, for whoever sits down there (yards/life/guests.ts). */
	readonly seats: Seat[] = [];
	/** Walls with ivy or wine on them. */
	readonly grown = new Set<Wall>();
	/** What is out from spring to autumn only, and what stands there in winter instead. */
	readonly warm: { solid: Heap; leaves: Leaves };
	readonly cold = { solid: new Heap(), rects: [] as Rect[], seats: [] as Seat[] };
	private readonly way: Clearway;
	private dice = 100;

	constructor(
		readonly r: Region,
		readonly mix: Mix,
		readonly known: Known,
		readonly height: HeightAt
	) {
		this.leaves = new Leaves(mix.seed);
		this.way = new Clearway(r, this.rects, known.sheds);
		this.warm = { solid: new Heap(), leaves: new Leaves(mix.seed + 0.37) };
	}

	next(): number {
		return pick(this.mix.seed, ++this.dice);
	}
	/** A whole number from a to b. */
	some(a: number, b: number): number {
		return a + Math.floor(this.next() * (b - a + 1));
	}

	/** Whether one can pass before a thing at a wall: nothing else within `far` metres of its front. */
	passable(t: Rect, far: number = WALK): boolean {
		const n = Math.ceil((t.hx * 2) / 0.4);
		for (let i = 0; i <= n; i++)
			for (const v of [0.3, 0.7, 1.1, far]) {
				const [x, z] = outOf(t, (i / n - 0.5) * 2 * t.hx, t.hz + v);
				if (!isOpen(this.r, x, z) || this.stands(x, z)) return false;
			}
		return true;
	}
	/** Whether something stands at a place already. */
	stands(x: number, z: number, room = 0): boolean {
		const { rects, known } = this;
		return (
			rects.some((o) => within(o, x, z, room)) ||
			known.sheds.some((o) => within(o, x, z, room)) ||
			known.trees.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + room)
		);
	}

	/** Whether a thing may stand there with `room` metres of air round it. */
	free(t: Rect, room = 0.12): boolean {
		const { r, kept, rects } = this;
		const [nu, nv] = [Math.ceil((t.hx * 2) / 0.35), Math.ceil((t.hz * 2) / 0.35)];
		for (let i = 0; i <= nu; i++)
			for (let j = 0; j <= nv; j++) {
				const [x, z] = outOf(t, (i / nu - 0.5) * 2 * t.hx, (j / nv - 0.5) * 2 * t.hz);
				if (!isOpen(r, x, z) || r.path[cellAt(r, x, z)] || DRIVEN.test(kindOf(r, x, z)))
					return false;
				if (this.stands(x, z, room) || kept.some((o) => within(o, x, z))) return false;
			}
		return !rects.some((o) => within(t, o.x, o.z, room)) && this.way.keeps(t);
	}

	/** Copies a shape to where a thing stands, and remembers it. */
	stand(shape: Heap, t: Rect, lean = 0, size = 1): Rect {
		this.solid.join(shape, put(t.x, this.height(t.x, t.z), t.z, t.turn, lean, size));
		this.rects.push(t);
		return t;
	}

	/** A place at the foot of a wall for something `long` and `deep`; null when none is left. */
	atWall(
		long: number,
		deep: number,
		tall: number,
		gap = 0.12,
		tries = 26
	): (Rect & { w: Wall }) | null {
		const { walls } = this.r;
		if (!walls.length) return null;
		for (let k = 0; k < tries; k++) {
			const w = walls[Math.floor(this.next() * walls.length)]!;
			// Shops and doors to a street have to be reached.
			if (w.s.length < long + 0.4 || w.f.grid.shops) continue;
			const u = long / 2 + 0.2 + this.next() * (w.s.length - long - 0.4);
			if (w.open.some(([a, b]) => u + long / 2 > a - 0.4 && u - long / 2 < b + 0.4)) continue;
			const out = deep / 2 + gap;
			const t = {
				x: w.s.ax + w.t[0] * u + w.n[0] * out,
				z: w.s.az + w.t[1] * u + w.n[1] * out,
				turn: Math.atan2(w.n[0], w.n[1]),
				...{ hx: long / 2, hz: deep / 2, tall }
			};
			// The half-metre map is too coarse for the last hand's breadth at the wall itself.
			const test = { ...t, x: t.x + w.n[0] * 0.3, z: t.z + w.n[1] * 0.3 };
			if (this.free(test) && this.passable(t)) return { ...t, w };
		}
		return null;
	}

	/** A place in the open, at least `clear` metres from all walls. */
	inOpen(long: number, deep: number, tall: number, clear = 1.6, tries = 40): Rect | null {
		const { r } = this;
		for (let k = 0; k < tries; k++) {
			const reach = r.yard.room * (0.5 + 1.6 * (k / tries));
			const [a, d] = [this.next() * 6.283, reach * Math.sqrt(this.next())];
			const [x, z] = [r.yard.at[0] + Math.cos(a) * d, r.yard.at[1] + Math.sin(a) * d];
			if ((r.far[cellAt(r, x, z)] ?? 0) < clear) continue;
			const turn = -this.mix.turn + (this.next() < 0.5 ? 0 : Math.PI / 2);
			const t = { x, z, turn, hx: long / 2, hz: deep / 2, tall };
			if (this.free(t, OPEN)) return t;
		}
		return null;
	}

	/** A point over the floor in a thing's own measure. */
	over(t: Rect, u: number, y: number, v: number): V3 {
		const [x, z] = outOf(t, u, v);
		return [x, this.height(t.x, t.z) + y, z];
	}
}
