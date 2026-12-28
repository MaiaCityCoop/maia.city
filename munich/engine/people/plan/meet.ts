// Who would walk into whom, decided once for all time. Where two lanes touch, their laps are made
// to last a multiple of the same seconds: then two people meet there on every round or never, and
// of two parties that would meet, the one that is out less often stays at home.
import { CORE } from '../../../city/geo';
import type { Person } from '../crowd';
import { type Loop, PACE, type Ways } from '../loops';
import { made } from '../../render/queue';

/** Seconds every such lap is a multiple of. */
const BEAT = 10;
/** Laps in beats: any two of them have a long common measure, so few people share a second. */
const LAPS = Array.from({ length: 9 }, (_, k) => [4, 5, 6, 7].map((n) => (n * 2 ** k) / 4))
	.flat()
	.filter((n) => Number.isInteger(n) || n > 4);
/** Metres between the middles of two people below which they touch. */
const TOUCH = 0.38;
/** Side of the squares places are looked up by; no two people touch from further away. */
const CELL = 1.2;
/** Metres along one loop within which people keep their distance by themselves. */
const OWN = 4;

/** Two places so close that people on their loops would touch there. */
type Spot = { i: number; j: number };
/** All of them between one loop and another, and the seconds after which their people meet anew. */
export type Meeting = { b: number; spots: Spot[]; every: number };

const sway = (l: Loop) => (l.pairs ? 0.3 : 0.08);

/** The places of all loops, looked up by where they lie. */
export class Places {
	private readonly cols = Math.ceil((CORE.maxX - CORE.minX) / CELL) + 1;
	private readonly rows = Math.ceil((CORE.maxZ - CORE.minZ) / CELL) + 1;
	private readonly head = new Int32Array(this.cols * this.rows).fill(-1);
	private readonly next: Int32Array;
	private readonly loop: Int32Array;

	constructor(private readonly ways: Ways) {
		const { at, loops } = ways;
		this.next = new Int32Array(at.length / 4).fill(-1);
		this.loop = new Int32Array(at.length / 4);
		loops.forEach(({ start, count }, l) => {
			for (let n = start; n < start + count; n++) {
				const c = this.cell(at[n * 4]!, at[n * 4 + 2]!);
				this.loop[n] = l;
				this.next[n] = this.head[c]!;
				this.head[c] = n;
			}
		});
	}

	private cell(x: number, z: number): number {
		const i = Math.min(Math.max(Math.floor((x - CORE.minX) / CELL), 1), this.cols - 2);
		const j = Math.min(Math.max(Math.floor((z - CORE.minZ) / CELL), 1), this.rows - 2);
		return j * this.cols + i;
	}

	/** Calls with every place in the nine squares around one, and the square of its distance. */
	private around(x: number, z: number, tell: (n: number, square: number) => void): void {
		const { at } = this.ways;
		const c = this.cell(x, z);
		for (let row = c - this.cols; row <= c + this.cols; row += this.cols)
			for (let k = row - 1; k <= row + 1; k++)
				for (let n = this.head[k]!; n >= 0; n = this.next[n]!) {
					const dx = at[n * 4]! - x;
					const dz = at[n * 4 + 2]! - z;
					tell(n, dx * dx + dz * dz);
				}
	}

	/** Whether somebody who stands here is brushed by nobody who walks. */
	calm(x: number, z: number): boolean {
		let calm = true;
		this.around(x, z, (n, square) => {
			if (square < (TOUCH + 0.04 + sway(this.ways.loops[this.loop[n]!]!)) ** 2) calm = false;
		});
		return calm;
	}

	/** Where people on two lanes can touch, looked up by the first loop. */
	readonly meetings = (): Meeting[][] => made(this.touching());

	*touching(): Generator<void, Meeting[][]> {
		const { at, loops } = this.ways;
		const out: Meeting[][] = loops.map(() => []);
		const note = (a: number, i: number, b: number, j: number) => {
			let own = out[a]!.find((m) => m.b === b);
			if (!own) out[a]!.push((own = { b, spots: [], every: 0 }));
			// Next to a place that is known people meet the same people a step later.
			for (let k = own.spots.length - 1, tries = 0; k >= 0 && tries < 9; k--, tries++) {
				const s = own.spots[k]!;
				if (Math.abs(s.i - i) < 2 && Math.abs(s.j - j) < 2) return;
			}
			own.spots.push({ i, j });
		};
		for (let n = 0; n < this.loop.length; n++) {
			if (n % 512 === 511) yield;
			const a = this.loop[n]!;
			const one = loops[a]!;
			this.around(at[n * 4]!, at[n * 4 + 2]!, (m, square) => {
				// Each pair is found once here and noted for both.
				if (m >= n) return;
				const b = this.loop[m]!;
				const other = loops[b]!;
				if (square > (TOUCH + sway(one) + sway(other)) ** 2) return;
				if (a === b && Math.min(n - m, one.count - n + m) * one.step < OWN) return;
				note(a, n - one.start, b, m - other.start);
				note(b, m - other.start, a, n - one.start);
			});
		}
		return out;
	}
}

/** How much a lap may leave the wished pace for having more seconds in common with those it meets. */
const SHARED = 0.15;

/** Laps of loops that touch others last a whole number of beats; those with lights do already. The
 * more of its lap two loops have in common, the more people find a second of their own there. */
export function keepTime(loops: readonly Loop[], meetings: readonly Meeting[][]): void {
	const set = loops.map((loop) => loop.gates.length > 0);
	loops.forEach((loop, l) => {
		if (!meetings[l]!.length || loop.gates.length) return;
		const long = loop.count * loop.step;
		const others = meetings[l]!.flatMap(({ b }) => (b !== l && set[b] ? [lapOf(loops[b]!)] : []));
		const cost = (n: number) => {
			const lap = n * BEAT;
			const alone = others.map((other) => 1 - gcd(lap, other) / Math.min(lap, other));
			const crowd = alone.reduce((sum, v) => sum + v, 0) / (others.length || 1);
			return Math.abs(Math.log(long / lap / loop.pace)) + SHARED * crowd;
		};
		const fits = LAPS.filter((n) => {
			const pace = long / (n * BEAT);
			return pace >= PACE.least && pace <= PACE.most;
		}).sort((a, b) => cost(a) - cost(b));
		if (fits.length) loop.pace = long / (fits[0]! * BEAT);
		set[l] = true;
	});
	meetings.forEach((list, l) => {
		for (const m of list) m.every = gcd(lapOf(loops[l]!), lapOf(loops[m.b]!));
	});
}

const mod = (v: number, n: number) => v - Math.floor(v / n) * n;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Where somebody is who has gone `s` metres on a loop. The same sum as People.whereIs. */
function spot(at: readonly number[], l: Loop, s: number, side: number, out: number[]): void {
	const n = mod(s, l.count * l.step) / l.step;
	const whole = Math.min(Math.floor(n), l.count - 1);
	const [p, q] = [(l.start + whole) * 4, (l.start + ((whole + 1) % l.count)) * 4];
	const swing = mod(at[q + 3]! - at[p + 3]! + Math.PI, Math.PI * 2) - Math.PI;
	const heading = at[p + 3]! + swing * (n - whole);
	out[0] = at[p]! + (at[q]! - at[p]!) * (n - whole) + Math.cos(heading) * side;
	out[1] = at[p + 2]! + (at[q + 2]! - at[p + 2]!) * (n - whole) + Math.sin(heading) * side;
}

const [one, two] = [
	[0, 0],
	[0, 0]
];
/** Whether two people touch when both come to these places, one some seconds after the other. */
function touch(at: readonly number[], a: Person, b: Person, { i, j }: Spot, late: number): boolean {
	const [la, lb] = [a.loop!, b.loop!];
	for (let t = -0.75; t <= 0.75; t += 0.125) {
		spot(at, la, i * la.step + t * la.pace, a.side, one);
		spot(at, lb, j * lb.step + (t + late) * lb.pace, b.side, two);
		if (Math.hypot(one[0]! - two[0]!, one[1]! - two[1]!) < TOUCH) return true;
	}
	return false;
}
const lapOf = (l: Loop) => Math.max(Math.round((l.count * l.step) / l.pace), 1);

/** Who is let out on lanes that touch others, party after party. */
class Guard {
	private readonly on: Person[][];
	constructor(
		private readonly ways: Ways,
		private readonly all: readonly Meeting[][]
	) {
		this.on = ways.loops.map(() => []);
	}

	private meets(p: Person, l: number, start: number): boolean {
		const { at, loops } = this.ways;
		const own = loops[l]!;
		const moved = { ...p, start };
		for (const { b, spots, every } of this.all[l]!) {
			const people = this.on[b]!;
			if (!people.length) continue;
			const other = loops[b]!;
			for (const s of spots) {
				const gone = (s.i * own.step - start) / own.pace - (s.j * other.step) / other.pace;
				for (const o of people) {
					const late = mod(gone + o.start / other.pace + every / 2, every) - every / 2;
					if (late < 1.2 && late > -1.2 && touch(at, moved, o, s, late)) return true;
				}
			}
		}
		return false;
	}

	/** Lets a party out if it walks into nobody, a little sooner or later if need be. */
	let(party: readonly Person[], l: number): boolean {
		if (!this.all[l]!.length) return true;
		const [first, own] = [party[0]!, this.on[l]!];
		for (const shift of first.loop!.gates.length ? [0] : SHIFTS) {
			const least = shift ? OWN / 2 : LEAST;
			const close = (p: Person) =>
				own.some((o) => apartOn(first.loop!, o.start, p.start + shift) < least);
			if (party.some(close)) continue;
			if (party.some((p) => this.meets(p, l, p.start + shift))) continue;
			for (const p of party) p.start += shift;
			own.push(...party);
			return true;
		}
		return false;
	}
}
/** Metres between two on one lane who were there from the beginning. */
const LEAST = 1;
/** Metres a party may start before or behind its place when somebody would be in its way. */
const SHIFTS = [0, 0.8, -0.8, 1.6, -1.6, 2.6, -2.6, 3.8, -3.8, 5.2, -5.2] as const;
function apartOn({ count, step }: Loop, a: number, b: number): number {
	const far = mod(a - b, count * step);
	return Math.min(far, count * step - far);
}

/** Everybody but those who would walk into somebody who is out more often than they are. */
export const apart = (...given: Parameters<typeof parting>): Person[] => made(parting(...given));

/** The same step by step, party by party. */
export function* parting(
	people: readonly Person[],
	ways: Ways,
	all: readonly Meeting[][]
): Generator<void, Person[]> {
	const number = new Map(ways.loops.map((l, i) => [l, i]));
	const parties = new Map<number, Person[]>();
	// A party is told by its seed: eight numbers for up to eight people.
	for (const p of people) {
		const key = Math.floor(p.seed / 8);
		const party = parties.get(key);
		if (party) party.push(p);
		else parties.set(key, [p]);
	}
	const guard = new Guard(ways, all);
	const out = new Set<Person>();
	yield;
	for (const party of [...parties.values()].sort((a, b) => a[0]!.rank - b[0]!.rank)) {
		if (guard.let(party, number.get(party[0]!.loop!)!)) for (const p of party) out.add(p);
		yield;
	}
	return people.filter((p) => out.has(p));
}
