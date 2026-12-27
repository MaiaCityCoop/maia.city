// Those on their way: up the stairs to their place in the hour before the match, down for a beer
// and back with two in their hands, out through the gates after the last whistle. Each of them is
// somebody who has a place: the seat stays empty while its owner is on the stairs. Where everybody
// is follows from the second alone.
import type { Leg } from '../plan/walk';
import { wayTo } from '../plan/walk';
import { END, HALF, SECOND } from '../match/clock';
import { chance } from '../../people/random';
import { clip, STRIDE } from './clips';
import { FAN_ROW, KIT } from './fan.glsl';
import { Table, WALKING } from './table';
import { AWAY, DOORS, fullAt } from './when';

/** Most that can be on their way at once; seconds a trip has, and metres a second. */
export const MOST = WALKING * FAN_ROW;
const ROUND = 140;
const PACE = 0.92;
/** Ways worked out in one frame. */
const PORTION = 20;

type Way = { legs: readonly Leg[]; far: Float32Array; long: number };
/** `key` is the number of the round it belongs to; who is -1 when nobody goes. */
type Trip = { key: number; who: number; way: Way | null };
export type Going = 'in' | 'out' | 'beer';
/** What walkers are up to for a while: no trip begins before it or ends after it. */
type Time = { going: Going; many: number; from: number; to: number };
/** As many set out in a second as places fill or empty, so that nobody just appears. */
const DAY: readonly Time[] = [
	{ going: 'in', many: 600, from: DOORS, to: -40 },
	{ going: 'beer', many: 12, from: -40, to: HALF + 15 },
	{ going: 'beer', many: 1000, from: HALF + 15, to: SECOND + 90 },
	{ going: 'beer', many: 12, from: SECOND + 90, to: END + 20 },
	{ going: 'out', many: 1790, from: END + 20, to: AWAY + ROUND }
];

/** What walkers are up to at a second, and how many of them. */
export const goings = (second: number | null): Time | null =>
	second === null ? null : (DAY.find((t) => second >= t.from && second < t.to) ?? null);

function measured(legs: readonly Leg[]): Way {
	const far = new Float32Array(legs.length);
	for (let i = 1; i < legs.length; i++) {
		const [a, b] = [legs[i - 1]!, legs[i]!];
		far[i] = far[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
	}
	return { legs, far, long: far.at(-1) ?? 0 };
}
/** The spot so many metres along a way. */
function along({ legs, far, long }: Way, d: number): readonly [number, number, number] {
	const at = Math.min(Math.max(d, 0), long);
	// The first leg that ends beyond it.
	let [i, high] = [1, legs.length - 1];
	while (i < high) {
		const middle = (i + high) >> 1;
		if (far[middle]! < at) i = middle + 1;
		else high = middle;
	}
	const [a, b] = [legs[i - 1]!, legs[i]!];
	const t = (at - far[i - 1]!) / Math.max(far[i]! - far[i - 1]!, 1e-4);
	return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
}

export class Walkers {
	/** Their numbers in the table, those who are to be seen right now. */
	readonly on: number[] = [];
	/** Whose place is empty meanwhile. */
	readonly away = new Set<number>();
	private readonly trips: (Trip | undefined)[] = [];
	/** Everybody with a place, in the order in which they come. */
	private readonly order: Uint32Array;

	constructor(private readonly table: Table) {
		const { list } = table.folk;
		const ids = list.flatMap((f, i) => (f.place && f.job === 'fan' ? [i] : []));
		this.order = Uint32Array.from(ids.sort((a, b) => list[a]!.turn - list[b]!.turn));
	}

	/** Forgets whose clothes they wear: everybody has changed. */
	undress(): void {
		this.trips.length = 0;
	}

	private whoAt(full: number): number {
		const { list } = this.table.folk;
		let [low, high] = [0, this.order.length - 1];
		while (low < high) {
			const mid = (low + high) >> 1;
			if (list[this.order[mid]!]!.turn < full) low = mid + 1;
			else high = mid;
		}
		return this.order[low]!;
	}

	update(second: number | null, atOnce: boolean): void {
		this.on.length = 0;
		this.away.clear();
		const now = goings(second);
		if (!now || second === null) return;
		let left = atOnce ? MOST : PORTION;
		for (let k = 0; k < now.many; k++) {
			const off = (k / now.many) * ROUND;
			const n = Math.floor((second - off) / ROUND);
			const start = off + n * ROUND;
			if (start < now.from || start + ROUND > now.to) continue;
			const key = now.from * 1000 + n;
			let trip = this.trips[k];
			if (trip?.key !== key) {
				if (left-- <= 0) continue;
				trip = this.begin(k, n, key, now, start);
			}
			if (trip.way) this.step(k, trip.who, trip.way, now.going, second - start);
		}
		if (this.on.length) this.table.line(now.many);
	}

	/** Who sets out: the one whose place fills or empties just then, or somebody thirsty. */
	private whose(k: number, n: number, { going, many }: Time, start: number): number {
		if (going === 'beer')
			return this.order[Math.floor(chance(n * 2048 + k, 91) * this.order.length * 0.78)]!;
		const at = going === 'in' ? start + ROUND : start;
		const who = this.whoAt(fullAt(at));
		// When fewer come than there are walkers, the one before was sent for the same place.
		return who === this.whoAt(fullAt(at - ROUND / many)) ? -1 : who;
	}

	private begin(k: number, n: number, key: number, now: Time, start: number): Trip {
		const who = this.whose(k, n, now, start);
		if (who < 0) return (this.trips[k] = { key, who, way: null });
		const seed = who * 3 + n;
		const [aside, ahead] = [chance(seed, 92) - 0.5, chance(seed, 93) - 0.5];
		// Side by side where there is room, one behind the other on the stairs.
		const way = measured(
			wayTo(this.table.folk.list[who]!.place!).map((leg) =>
				/concourse|forecourt/.test(leg.what)
					? { ...leg, x: leg.x + aside * 0.8, z: leg.z + ahead * 0.8 }
					: leg
			)
		);
		const { rows, walkers, wearer } = this.table;
		const [from, to] = [Table.at(who), Table.at(walkers + k)];
		rows.copyWithin(to, from, from + 24);
		wearer[walkers + k] = who;
		const trip = { key, who, way };
		this.trips[k] = trip;
		return trip;
	}

	/** Puts one of them where they are `gone` seconds after they set out. */
	private step(k: number, who: number, way: Way, going: Going, gone: number): void {
		const { long } = way;
		// Whoever has far to go steps out, so that every way fits into the time.
		const pace = Math.max(PACE, long / (ROUND - 3));
		let d = long - (ROUND - gone) * pace;
		let back = false;
		if (going === 'out') [d, back] = [long - gone * pace, true];
		if (going === 'beer') {
			this.away.add(who);
			// Down, a while at the counter where nobody sees them, and up again.
			back = gone < ROUND / 2;
			if (back) d = long - gone * pace;
		}
		if (d < 0.05 || d > long) return;
		const id = this.table.walkers + k;
		const [x, y, z] = along(way, d);
		const [p, , q] = along(way, d - 0.35);
		const [u, , v] = along(way, d + 0.35);
		const sign = back ? -1 : 1;
		const { rows } = this.table;
		const at = Table.at(id);
		rows[at] = x;
		rows[at + 1] = y;
		rows[at + 2] = z;
		rows[at + 3] = Math.atan2((u - p) * sign, -(v - q) * sign);
		const how = going === 'beer' && !back ? 'carry' : 'walk';
		rows[at + 4] = (clip(how) + 1) * 64 + KIT.mover;
		rows[at + 11] = ((back ? long - d : d) / (STRIDE * rows[at + 8]!)) % 64;
		this.on.push(id);
	}
}
