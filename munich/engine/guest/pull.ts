// How one car leaves the traffic and slips back into it, although the traffic knows nothing of it.
//
// The others drive as they always would, and their next two minutes are known (ahead.ts). So a car
// only leaves its place where it touches nobody's known course, neither on its way to the kerb nor
// while it stands. And it goes on in the place of another car that passes somewhere near: that one
// is not drawn from then on, its place in the queue is ours, and whoever follows keeps their
// distance to us.
import { SIZE } from '../traffic/sim/kinds';
import { VEHICLES } from '../traffic/sim/state';
import { type Ahead, STEP } from './ahead';
import { onOwn, onTime } from './alone';
import { type Body, Crowd } from './crowd';
import { type Halt, type Kerb, slant } from './kerb';
import { along, routeOf, type Shift } from './route';
import type { Drive, Stand } from './script';
import { onward, type Reach, towards } from './ways';

/** Slower than this somebody stands in a queue; nobody turns out of one or into one. */
const CRAWL = 2.5;
/** Metres one drives alone at most: to the kerb, and from there back to the others. */
const ALONE = 420;
const AGAIN = 800;
/** Places in the traffic looked at in one go; the next ones have their turn a step later. */
const TRIES = 7;
const TURNS = 4;
/** Steps a place has to last at least, and those after which it is as good as any. */
const BRIEF = 150;
const LONG = 420;
/** And too few to let a guest out again on the way. */
const VAIN = 260;
/** Seconds one would rather wait than take a place that does not last. */
export const RATHER = 30;
/** Metres from the kerb after which one looks whether anybody still sees the car. */
const GONE = [60, 90, 130, 180, 240, 310, 390];

/** `waits` is how long it stands after everybody is seated, as far as is known now; `next` how. */
export type Stop = { way: Own[]; stand: Stand; halt: Halt; waits: number; next?: Start };
/** With no `who` it drives alone to where nobody sees it, and is gone. */
export type Start = {
	way: Own[];
	from: number;
	who: number;
	step: number;
	/** Alone to another kerb (tour.ts). */
	end?: { stand: Stand; halt: Halt };
	/** The place it takes leaves the drawn world before long. */
	short?: boolean;
	/** So soon, or without a kerb on the way, that a guest would only be put down at the edge. */
	vain?: boolean;
};
export type Own = Drive | Stand;

const cost = (a: Start) => a.from + (a.short ? RATHER : 0);
/** Whether one way to go on is to be liked more than the one known so far. */
export const better = (a: Start, b: Start | null, after: number): boolean =>
	!b || b.from < after || cost(a) < cost(b);

type Chance = {
	who: number;
	to: Reach;
	step: number;
	about: number;
	vain: boolean;
	short: boolean;
};
type Unseen = (who: number) => boolean;
export type Sees = (x: number, z: number) => boolean;

const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

export class Pull {
	readonly crowd: Crowd;
	/** Somebody has waited so long that a short way is better than none. */
	anyway = false;
	private readonly after = new Map<number, Map<number, Reach>>();
	private readonly before = new Map<number, Map<number, Reach>>();

	constructor(
		readonly ahead: Ahead,
		readonly kerb: Kerb
	) {
		this.crowd = new Crowd(ahead, kerb);
	}

	get plan() {
		return this.ahead.world.plan;
	}

	/** Lanes around a halt by their number: those after it, or those before it. */
	lanes(path: number, use: number, after: boolean): Map<number, Reach> {
		const known = after ? this.after : this.before;
		const key = path * 4 + use;
		let map = known.get(key);
		if (!map) {
			const [ways, most] = after ? ([onward, AGAIN] as const) : ([towards, ALONE] as const);
			const list = ways(this.plan, path, use, most);
			known.set(key, (map = new Map(list.map((r) => [r.lane, r]))));
		}
		return map;
	}

	/** The first step from `from` on at which `i` is where it can turn towards a halt, or -1. */
	reaches(i: number, halt: Halt, body: Body, from: number): number {
		const { ahead } = this;
		const lanes = this.lanes(halt.path, body.use, false);
		for (let n = from; n <= ahead.last; n += 3) {
			const path = ahead.path(n, i);
			if (path === halt.path ? ahead.s(n, i) < halt.s - 8 : lanes.has(path)) return n;
		}
		return -1;
	}

	/**
	 * How vehicle `i` could stop at a halt, or null. It has to be able to stand there for `least`
	 * seconds, until somebody comes past in whose place it can go on. `away` is not drawn meanwhile.
	 */
	stop(
		i: number,
		halt: Halt,
		body: Body,
		from: number,
		least: number,
		away = -1,
		sees: Sees | null = null
	): Stop | null {
		const { ahead } = this;
		const lanes = this.lanes(halt.path, body.use, false);
		let tries = 0;
		for (let n = from; n <= ahead.last && tries < 3; n++) {
			const path = ahead.path(n, i);
			const reach = lanes.get(path);
			if (!reach) continue;
			// As late in every lane as one can still turn off or brake.
			let last = n;
			while (last < ahead.last && ahead.path(last + 1, i) === path) last++;
			if (path === halt.path) while (last > n && ahead.s(last, i) >= halt.s) last--;
			for (let m = last, k = 0; m >= n && k < 3; m -= 2) {
				const way = this.brakes(i, m, reach, halt, body);
				if (!way) continue;
				k++;
				tries++;
				const stop = this.stands(way, i, halt, body, least, away, sees);
				if (stop) return stop;
				m -= 3;
			}
			n = last;
		}
		return null;
	}

	/** The drive of `i` from step `n` to the kerb, or null where it cannot be done. */
	private brakes(i: number, n: number, reach: Reach, halt: Halt, body: Body): Own[] | null {
		const { ahead, plan } = this;
		const v = ahead.v(n, i);
		if (v < CRAWL) return null;
		const route = routeOf(ahead, i, ahead.world.now.clock[0]!, n);
		if (route.paths.at(-1) !== reach.lane) return null;
		// From the lane it is in, on by the way to the halt.
		const begin = route.from.at(-1)!;
		route.paths.push(...reach.route.paths.slice(1));
		route.from.push(...reach.route.from.slice(1).map((at) => begin + at));
		const u = begin + reach.at + halt.s;
		const long = slant(halt.off);
		const shift: Shift | null = long
			? { from: u - body.nose - body.base - long, long, wide: halt.off, back: false }
			: null;
		// It cannot have begun to pull aside before it left its place.
		if (shift && shift.from < ahead.run(n, i) - body.nose) return null;
		const way = { plan, route, shift, top: body.top };
		return onOwn(way, [ahead.run(n, i), v], [u, 0], n * STEP);
	}

	/** The stop at the end of a way, or null where it cannot stay or not go on. */
	stands(
		way: Own[],
		i: number,
		halt: Halt,
		body: Body,
		least: number,
		away: number,
		sees: Sees | null
	): Stop | null {
		const { crowd } = this;
		if (!crowd.free(way, body, i, away)) return null;
		const { route, shift, to: from } = way.at(-1)!;
		const u = route.from.at(-1)! + halt.s;
		const first = Math.ceil(from / STEP);
		const until = crowd.stands(route, u, body, shift, first, i, away) * STEP;
		if (until - from < least) return null;
		const stand: Stand = { does: 'stand', route, from, to: until, u, shift };
		const after = from + least;
		// Whoever has let a guest out drives off alone: nobody can tell now whom they will look at.
		const next = sees
			? (this.vanishes(stand, halt, body, after, i, sees) ??
				this.leaves(stand, halt, body, after, i))
			: this.leaves(stand, halt, body, after, i);
		// Nobody takes a guest along who only goes to the edge of the world.
		if (!next || (next.vain && !this.anyway)) return null;
		return { way, stand, halt, waits: next.from - after, next };
	}

	/**
	 * The first place in the traffic that a car at the kerb can take, setting off at `after` or later.
	 * `may` tells whether a vehicle can vanish now without anybody seeing it.
	 */
	leaves(
		stand: Stand,
		halt: Halt,
		body: Body,
		after: number,
		away: number,
		may?: Unseen
	): Start | null {
		const { ahead } = this;
		const ways = this.lanes(halt.path, body.use, true);
		const list: Chance[] = [];
		const from = Math.max(Math.ceil(after / STEP), ahead.first);
		for (let k = 0; k < VEHICLES; k++) {
			if (k === away || !this.suits(k, body) || (may && !may(k))) continue;
			for (let n = from, last = -1; n <= ahead.last; n += 5) {
				const lane = ahead.path(n, k);
				if (lane === last) continue;
				const to = ways.get(lane);
				if (!to) continue;
				last = lane;
				const rim = ahead.rim(k, n) - n;
				if (rim < BRIEF) break;
				// Good enough to know whom to look at first.
				const about = n * STEP - (to.at + ahead.s(n, k) - halt.s) / 7 - 4;
				if (about < after - 5) continue;
				const vain = rim < VAIN || !this.lands(k, n, body);
				const short = vain || rim < LONG;
				const late = Math.max(about, after) + (short ? RATHER : 0);
				list.push({ who: k, to, step: n, about: late, short, vain });
			}
		}
		list.sort((a, b) => a.about - b.about || a.step - b.step || a.who - b.who);
		const skip = list.length > TRIES * 2 ? (ahead.last % TURNS) * TRIES : 0;
		for (const chance of list.slice(skip, skip + TRIES)) {
			const start = this.join(chance, stand, halt, body, after, away);
			if (start) return { ...start, short: chance.short, vain: chance.vain };
		}
		return null;
	}

	/** Whether a guest could be let out somewhere on the way of `k` that is known from `n` on. */
	private lands(k: number, n: number, body: Body): boolean {
		const { ahead, kerb, plan } = this;
		for (let m = n + 60; m < ahead.last; m += 25) {
			const path = ahead.path(m, k);
			if (path < 0 || path >= plan.lanes || !ahead.v(m, k)) continue;
			if (kerb.allows(path, ahead.s(m, k), body, body.width, body.use) !== null) return true;
		}
		return false;
	}

	/** Whether a body can sit in the place of a vehicle: the same lanes, and not much longer. */
	private suits(k: number, body: Body): boolean {
		const { world } = this.ahead;
		if (!(world.cars.use[k]! & body.use) || world.kinds[k] === 'bus') return false;
		return body.length < SIZE[world.kinds[k]!].length + 0.85;
	}

	private shiftOut(halt: Halt, body: Body): Shift | null {
		const long = slant(halt.off);
		return long ? { from: halt.s - body.nose, long, wide: halt.off, back: true } : null;
	}

	private join(
		{ who, to, step }: Chance,
		stand: Stand,
		halt: Halt,
		body: Body,
		after: number,
		away: number
	): Start | null {
		const { ahead, plan } = this;
		const shift = this.shiftOut(halt, body);
		// Both axles have to be on the lane by then, and back in its middle.
		const least = Math.max(
			to.at + body.length + 1,
			halt.s + body.base + body.nose + (shift?.long ?? 0)
		);
		const way = { plan, route: to.route, shift, top: body.top };
		let tries = 0;
		for (let n = step; n <= ahead.last && tries < 3; n += 3) {
			if (ahead.path(n, who) !== to.lane) return null;
			const [u, v] = [to.at + ahead.s(n, who), ahead.v(n, who)];
			if (v < CRAWL || u < least) continue;
			const acts = onTime(way, [halt.s, 0], [u, v], after, n * STEP);
			if (!acts) continue;
			const { from } = acts[0]!;
			if (from > stand.to) return null;
			tries++;
			if (this.crowd.free(acts, body, who, away)) return { way: acts, from, who, step: n };
		}
		return null;
	}

	/** Alone out of sight: after `after`, to the first place on any way that `sees` does not see. */
	vanishes(
		stand: Stand,
		halt: Halt,
		body: Body,
		after: number,
		away: number,
		sees: Sees
	): Start | null {
		const { plan, crowd } = this;
		const shift = this.shiftOut(halt, body);
		if (after > stand.to) return null;
		for (const far of GONE)
			for (const { lane, at, route } of this.lanes(halt.path, body.use, true).values()) {
				const u = halt.s + far;
				if (u < at || u > at + plan.paths.length[lane]!) continue;
				along(plan, route, u - body.length / 2, spot);
				if (sees(spot.x, spot.z)) continue;
				const way = { plan, route, shift, top: body.top };
				const acts = onOwn(way, [halt.s, 0], [u, 2.6], after);
				if (!acts || !crowd.free(acts, body, -1, away)) continue;
				return { way: acts, from: after, who: -1, step: 0 };
			}
		return null;
	}
}
