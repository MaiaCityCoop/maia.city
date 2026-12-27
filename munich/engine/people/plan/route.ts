// The line somebody takes along a walk: near where they would like to go, round everything that
// stands there, with a wide berth where there is room, and not on the heels of the next lane.
import { SURFACES, type Surface } from '../../../city/layers';
import type { Corridor } from '../corridor';
import { type Floor, WALL } from '../floor';
import type { Bodies } from './bodies';

/** Places looked at to either side of where one would like to walk, and metres between them. */
const [SPAN, FINE] = [8, 0.28] as const;
const SLOTS = 2 * SPAN + 1;
/** Metres before and behind something in the way on which one may leave one's own line. */
const CALM = 7;
/** Places one may go sideways while going a metre ahead. */
const SWING = 2;
/** Nobody passes closer than this to anything, and everybody likes to keep this far. */
export const [CLEAR, EASY] = [0.32, 0.6] as const;
/** Two abreast need this much from their middle to anything. */
export const ABREAST = 0.46;
/** Metres between two lanes that go beside each other. */
const BESIDE = 0.85;
/** Lanes one walk has at most, on both sides together. */
const LANES = 24;

/** Where other lanes of this walk lead already, row by row. */
export class Beside {
	private readonly many: Uint8Array;
	private readonly at: Float32Array;
	constructor(rows: number) {
		this.many = new Uint8Array(rows);
		this.at = new Float32Array(rows * LANES);
	}
	add(row: number, across: number): void {
		if (this.many[row]! < LANES) this.at[row * LANES + this.many[row]!++] = across;
	}
	/** Metres missing to a full berth. */
	crowd(row: number, across: number): number {
		let least = BESIDE;
		const end = row * LANES + this.many[row]!;
		for (let k = row * LANES; k < end; k++) {
			const far = Math.abs(this.at[k]! - across);
			if (far < least) least = far;
		}
		return BESIDE - least;
	}
}

/** Metres kept from what sweeps over a square on rails or wheels, and from the kerb of a road. */
export const SWEPT = 0.5;
const KERB = 0.45;

/** `swept` holds the middle of every track and lane that is no road of its own to the floor. */
export type Ground = { floor: Floor; bodies: Bodies; swept?: Bodies };
/** Whether somebody may set a foot on a surface, by its number. */
const OPEN = Uint8Array.from({ length: 64 }, (_, s) =>
	s === WALL || (['grass', 'wood', 'water'] as Surface[]).includes(SURFACES[s]!) ? 0 : 1
);

/** The cheapest line from row to row. One of these serves many walks, for its room is kept. */
export class Router {
	private cost = new Float64Array(0);
	private back = new Int8Array(0);
	private calm = new Uint8Array(0);
	/** What one's own line costs at each row: asked once, for most rows need nothing else. */
	private plain = new Float32Array(0);
	/** Set while a line is looked for that has room for two abreast where there is any. */
	private abreast = false;

	constructor(private readonly ground: Ground) {}

	private price(c: Corridor, row: number, across: number, beside: Beside): number {
		if (across > c.right[row]! + 0.2 || across < -c.left[row]! - 0.2) return Infinity;
		const x = c.x[row]! + c.nx[row]! * across;
		const z = c.z[row]! + c.nz[row]! * across;
		const { floor, bodies, swept } = this.ground;
		// Metres to the edge of the walk on the nearer side; up to there the walk is paved.
		const edge = Math.min(c.right[row]! - across, c.left[row]! + across);
		if (edge < 0 && !OPEN[floor.at(x, z)]) return Infinity;
		const gap = bodies.gap(x, z);
		if (gap < CLEAR) return Infinity;
		let sum = gap < EASY ? (EASY - gap) * 4 : 0;
		if (this.abreast) {
			if (gap < ABREAST + 0.06) sum += 3;
			if (edge < 0.5) sum += 3;
		}
		if (swept && swept.gap(x, z) < SWEPT) sum += 2.5;
		if (edge < KERB && !floor.driven(x, z)) {
			// A mirror or a bumper reaches over the kerb.
			const [kx, kz] = [c.nx[row]! * KERB, c.nz[row]! * KERB];
			if (floor.driven(x + kx, z + kz) || floor.driven(x - kx, z - kz)) sum += 1.5;
		}
		return sum + beside.crowd(row, across) * 4;
	}

	/** Goes ahead from one row towards another; the last row that can be reached, or -1. */
	go(c: Corridor, wish: Float32Array, from: number, to: number, beside: Beside, two = false) {
		this.abreast = two;
		const size = (to - from + 1) * SLOTS;
		if (this.cost.length < size) {
			this.cost = new Float64Array(size * 2);
			this.back = new Int8Array(size * 2);
		}
		const { cost, back } = this;
		const calm = this.calmOf(c, wish, from, to, beside);
		// The places that can be reached in the row before.
		let [low, high] = [0, SLOTS - 1];
		for (let row = from; row <= to; row++) {
			const [at, last] = [(row - from) * SLOTS, (row - from - 1) * SLOTS];
			// Where the walk bends or widens, the same place across has another number.
			const slid = row > from ? Math.round((wish[row]! - wish[row - 1]!) / FINE) : 0;
			cost.fill(Infinity, at, at + SLOTS);
			// Where nothing is about, people walk where they like to.
			const quiet = calm[row - from]! >= CALM;
			const first = Math.max(low - slid - SWING, quiet ? SPAN : 0);
			const end = Math.min(high - slid + SWING, quiet ? SPAN : SLOTS - 1);
			[low, high] = [SLOTS, -1];
			for (let s = first; s <= end; s++) {
				let best = row > from ? Infinity : 0;
				let step = 0;
				if (row > from)
					for (let d = -SWING; d <= SWING; d++) {
						const p = s + slid + d;
						if (p < 0 || p >= SLOTS) continue;
						const sum = cost[last + p]! + d * d * 0.3;
						if (sum >= best) continue;
						best = sum;
						step = slid + d;
					}
				if (best === Infinity) continue;
				const off = (s - SPAN) * FINE;
				const own =
					s === SPAN ? this.plain[row - from]! : this.price(c, row, wish[row]! + off, beside);
				if (own === Infinity) continue;
				cost[at + s] = best + own + off * off * 0.5;
				back[at + s] = step;
				low = Math.min(low, s);
				high = s;
			}
			if (high < 0) return row - 1 >= from ? row - 1 : -1;
		}
		return to;
	}

	/** For each row, how far it is to the nearest one where something is in the way, up to CALM. */
	private calmOf(c: Corridor, wish: Float32Array, from: number, to: number, beside: Beside) {
		const many = to - from + 1;
		if (this.calm.length < many) {
			this.calm = new Uint8Array(many * 2);
			this.plain = new Float32Array(many * 2);
		}
		const { calm, plain } = this;
		for (let k = 0, run = CALM; k < many; k++) {
			const at = wish[from + k]!;
			const even = !k || Math.abs(at - wish[from + k - 1]!) < 0.35;
			plain[k] = this.price(c, from + k, at, beside);
			run = even && plain[k]! < 0.5 ? Math.min(run + 1, CALM) : 0;
			calm[k] = run;
		}
		for (let k = many - 2; k >= 0; k--) calm[k] = Math.min(calm[k]!, calm[k + 1]! + 1);
		return calm;
	}

	/** Metres across of the line that `go` found, for every row up to `end`. */
	line(wish: Float32Array, from: number, end: number): Float32Array {
		const out = new Float32Array(end - from + 1);
		let [s, least] = [0, Infinity];
		for (let k = 0; k < SLOTS; k++) {
			const sum = this.cost[(end - from) * SLOTS + k]!;
			if (sum < least) [s, least] = [k, sum];
		}
		for (let row = end; row >= from; row--) {
			out[row - from] = wish[row]! + (s - SPAN) * FINE;
			s += this.back[(row - from) * SLOTS + s]!;
		}
		return out;
	}
}
