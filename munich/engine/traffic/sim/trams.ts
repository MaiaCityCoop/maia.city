// The trams: they run to the timetable on their own rails, wait at stops, obey the lights, and
// everybody else gives way to them, as in Munich. No tram enters a knot of points and crossings
// before it can leave it again, so none ever stands in the way of another that stands in its own.
import { TRAM_BRAKES, type Yield } from '../folk/yield';
import { type Contact, pathAt, trackAt } from '../network/contacts';
import type { Plan } from '../network/plan';
import { GREEN, RED } from '../network/signals';
import { Ahead } from '../network/lines/ahead';
import { PAST, TAKEN } from '../network/lines/routes';
import { DWELL, HOUR, type Trip } from '../network/lines/service';
import { type Bars, JOIN, SHUT } from './bars';
import { chance, tramLength } from './kinds';
import { Knots } from './knots';
import { type State, TRAMS } from './state';
import { STEP } from './cars';

const PULL = 1;
const BRAKE = 1.1;
const REST = 2;
const SIGHT = 90;
/** The shortest and the longest time at a stop on the way, in seconds. */
const QUICK = 13;
const LONGEST = 50;
/** Metres a second below which nobody dawdles, however early. */
const SLOW = 6;
/** Seconds after which a tram no longer waits for the cars behind a knot to be gone. */
const PATIENT = 45;
/** Seconds after which a tram behind another one at the terminus opens its doors there. */
const SECOND = 12;
/** Metres after its beginning from which on a tram comes into a way from the side. */
const IN = 2.5;
const NOBODY = -1;

export class Trams {
	readonly length = new Float32Array(TRAMS);
	readonly sections = new Uint8Array(TRAMS);
	/** Lanes that start at the edge of the drawn world. */
	private readonly doors: Set<number>;
	/** For every route, its contacts with the roads. */
	private readonly roads: Ahead[];
	private readonly knots: Knots;
	private lead = 0;
	private leadV = 0;
	/** The buses, told by the world: they say how far a tram may go before it meets one. */
	/** People on foot; they do not wait for a tram either. Set by the world, as the buses are. */
	folk?: Yield;
	buses?: { before(path: number, s: number, v: number): { lead: number; leadV: number } };

	constructor(
		private plan: Plan,
		private now: State,
		private bars: Bars,
		private carLength: Float32Array
	) {
		this.doors = new Set(plan.net.links.filter((l) => l.junction === -2).map((l) => l.b));
		for (let t = 0; t < TRAMS; t++) {
			this.sections[t] = chance(t, 77) < 0.4 ? 3 : 4;
			this.length[t] = tramLength(this.sections[t]!);
		}
		this.roads = plan.byRoute.map((list) => new Ahead(list));
		this.knots = new Knots(plan, now, this.length, carLength, this.roads);
	}

	private get second(): number {
		return this.now.clock[0]! * STEP;
	}

	/** Puts every tram where the timetable has it at this second of the hour. */
	place(): void {
		const { now, plan } = this;
		const hour = now.hour[0]!;
		now.tramRun.fill(NOBODY);
		now.tramRoute.fill(NOBODY);
		const at = this.second;
		for (const trip of plan.service.of(hour)) {
			// The round before and the one before that are still on their way.
			const first = Math.ceil((at - trip.end) / HOUR);
			for (let k = first; k * HOUR + trip.begin <= at; k++) this.put(trip, k * HOUR);
		}
	}

	private put(trip: Trip, base: number): void {
		const { now, plan } = this;
		const at = this.second;
		const t = now.tramRun.indexOf(NOBODY);
		if (t < 0) return;
		let leg = 0;
		while (leg + 1 < trip.legs.length) {
			const { run, zero } = trip.legs[leg]!;
			const { after } = plan.runs[run]!;
			if (at < base + zero + after.at(-1)! + DWELL) break;
			leg++;
		}
		const { run, zero } = trip.legs[leg]!;
		const spot = plan.service.spot(run, at - base - zero);
		if (spot.s < 0) return;
		this.begin(t, run, base + zero, spot.s, trip.legs[leg + 1], base);
		now.tramStop[t] = spot.stop;
		now.tramHalt[t] = spot.halt;
		// Whoever would stand in somebody waits a little further back.
		for (let tries = 0; tries < 60 && !this.knots.clear(t); tries++) {
			now.tramS[t]! -= 12;
			now.tramHalt[t] = 0;
		}
		const { tramStop, tramS } = now;
		const stops = plan.tramStops[run]!;
		while (tramStop[t]! > 0 && stops[tramStop[t]! - 1]! > tramS[t]! + 1.4) tramStop[t]!--;
		now.tramGrant[t] = this.knots.passed(now.tramRoute[t]!, tramS[t]!);
		if (tramS[t]! < 0) this.leave(t);
	}

	private begin(t: number, run: number, zero: number, s: number, then?: Trip['legs'][0], base = 0) {
		const { now, plan } = this;
		now.tramRun[t] = run;
		now.tramRoute[t] = plan.runs[run]!.route;
		now.tramZero[t] = Math.round(zero / STEP);
		now.tramS[t] = s;
		now.tramV[t] = now.tramA[t] = now.tramHalt[t] = now.tramWait[t] = 0;
		now.tramStop[t] = 0;
		now.tramGrant[t] = this.knots.passed(now.tramRoute[t]!, s);
		now.tramThen[t] = then ? then.run : NOBODY;
		now.tramThenZero[t] = then ? Math.round((base + then.zero) / STEP) : 0;
	}

	private leave(t: number): void {
		this.now.tramRun[t] = this.now.tramRoute[t] = NOBODY;
	}

	private colourAt(gate: { junction: number; turn: number }): number {
		if (gate.turn < 0) return GREEN;
		return this.plan.signals.colour(gate.junction, gate.turn, this.second);
	}

	/** Tells everybody else where trams are and where they are about to be, and lets those of the
	 * timetable in that are due. */
	announce(): void {
		const { now, plan, bars } = this;
		this.enter();
		bars.clear();
		for (let t = 0; t < TRAMS; t++) {
			const route = now.tramRoute[t]!;
			if (route === NOBODY) continue;
			const [s, v] = [now.tramS[t]!, now.tramV[t]!];
			let ahead = v > 0.5 || now.tramA[t]! > 0 ? Math.max(12, v * 3.4 + 9) : 0;
			if (now.tramHalt[t]! > 3) ahead = 0;
			for (const g of plan.gates[route]!)
				if (g.at > s && g.at < s + ahead && this.colourAt(g) !== GREEN) ahead = g.at - s;
			const [tail, road] = [s - this.length[t]!, this.roads[route]!];
			for (let k = road.from(tail - 1); k < road.list.length; k++) {
				const c = road.list[k]!;
				if (c.t0 > s + ahead) break;
				if (c.t1 < tail - 1) continue;
				if (!c.same) bars.put(c.path, c.p0, SHUT);
				else if (s > c.t0) {
					const back = Math.max(pathAt(c, Math.max(tail, c.t0)), 0);
					// Until its tail has come in too, its flank stands where the shared stretch begins.
					bars.put(c.path, back, tail < c.t0 && c.p0 > IN ? JOIN : v);
				} else if (c.p0 > IN || this.doors.has(c.path))
					bars.put(c.path, c.p0 > IN ? c.p0 : 0, JOIN);
			}
		}
	}

	/** Lets in at the edge of the world whoever the timetable has there in this step. */
	private enter(): void {
		const { now, plan } = this;
		const round = HOUR / STEP;
		const step = now.clock[0]!;
		const at = ((step % round) + round) % round;
		for (const trip of plan.service.of(now.hour[0]!)) {
			const begin = Math.round(trip.begin / STEP);
			if ((((begin - at) % round) + round) % round !== 0) continue;
			// Not the place of one that has just left: its passengers would come along.
			const from = (step + round) % TRAMS;
			const next = now.tramRun.indexOf(NOBODY, from);
			const t = next < 0 ? now.tramRun.indexOf(NOBODY) : next;
			if (t < 0) return;
			const [first, then] = trip.legs;
			const base = step * STEP - trip.begin;
			this.begin(t, first!.run, base + first!.zero, 0, then, base);
			// Behind whoever is still coming in, further out where nobody sees it.
			for (let tries = 0; tries < 20 && !this.knots.clear(t); tries++) now.tramS[t]! -= 20;
		}
	}

	private see(gap: number, v: number): void {
		if (gap < this.lead) {
			this.lead = gap;
			this.leadV = v;
		}
	}

	/** Cars on the tracks in front of a tram. */
	private cars(s: number, c: Contact): void {
		const { now, plan } = this;
		const length = plan.paths.length[c.path]!;
		for (let i = now.last[c.path]!; i !== -1; i = now.ahead[i]!)
			this.car(s, c, now.s[i]!, now.s[i]! - this.carLength[i]!, now.v[i]!);
		const gone = now.gone[c.path]!;
		if (gone === -1) return;
		const front = now.past[gone] === c.path ? length + now.s[gone]! : -1;
		if (front > 0 && now.path[gone] !== c.path)
			this.car(s, c, front, front - this.carLength[gone]!, now.v[gone]!);
	}

	private car(s: number, c: Contact, front: number, back: number, v: number): void {
		if (front < c.p0 - 0.2 || back > c.p1 - 0.3) return;
		if (!c.same || (back < c.p0 && s < c.t0)) {
			this.see(c.t0 - 1 - s, 0);
			return;
		}
		const at = trackAt(c, Math.max(back, c.p0));
		if (at > s - 1.5) this.see(at - s, v);
	}

	/** Asks for the next knots once nothing but the knots themselves could hold it up. */
	private ask(t: number, route: number, s: number, v: number): void {
		const { now, plan } = this;
		const knots = plan.tramRails.knots[route]!;
		const { at, last } = this.knots.holds[route]!;
		const run = plan.runs[now.tramRun[t]!]!;
		const stop = plan.tramStops[now.tramRun[t]!]![now.tramStop[t]!];
		for (let k = now.tramGrant[t]! + 1; k < knots.length; k = last[k]! + 1) {
			const hold = at[k]!;
			const left = hold - s;
			if (left > Math.max(30, (v * v) / 1.6 + 25)) return;
			const here = this.holds(t, s) ? run.wait + PAST : now.tramHalt[t] === 0 ? stop : undefined;
			const stands = here !== undefined && here < hold + 0.5;
			const red = plan.gates[route]!.some(
				(g) => g.at > s && g.at <= knots[k]!.from && this.colourAt(g) === RED
			);
			const all = knots.slice(k, last[k]! + 1);
			const open = () =>
				all.every((knot) => this.knots.free(t, knot)) &&
				(now.tramWait[t]! > PATIENT || !this.knots.queued(t, all.at(-1)!));
			if (stands || red || now.tramHalt[t]! > 2 || !open()) {
				this.see(Math.max(left - 1, 0.05) + REST - 1, 0);
				return;
			}
			now.tramGrant[t] = last[k]!;
		}
	}

	decide(t: number): void {
		const { now, plan } = this;
		const route = now.tramRoute[t]!;
		if (route === NOBODY) return;
		const s = now.tramS[t]!;
		const v = now.tramV[t]!;
		this.lead = SIGHT;
		this.leadV = 40;
		const road = this.roads[route]!;
		const { list } = road;
		for (let k = road.from(s); k < list.length; k++) {
			const c = list[k]!;
			if (c.t0 > s + SIGHT) break;
			if (c.t1 >= s) this.cars(s, c);
		}
		for (let j = 0; j < TRAMS; j++)
			if (j !== t && now.tramRoute[j] !== NOBODY) this.see(this.knots.gap(t, j), now.tramV[j]!);
		const bus = this.buses?.before(plan.rails + route, s, v);
		if (bus) this.see(bus.lead, bus.leadV);
		this.ask(t, route, s, v);
		for (const g of plan.gates[route]!) {
			const left = g.at - s;
			if (left < 0 || left > SIGHT) continue;
			const colour = this.colourAt(g);
			if (colour === RED || (colour !== GREEN && (v * v) / 2.6 < left))
				this.see(left + REST - 0.5, 0);
		}
		const stop = plan.tramStops[now.tramRun[t]!]![now.tramStop[t]!];
		if (stop !== undefined) this.see(stop - s + REST, 0);
		if (this.holds(t, s)) this.see(plan.runs[now.tramRun[t]!]!.wait + PAST - s + REST, 0);
		if (now.tramHalt[t]! > 0) this.see(0, 0);
		const cap = plan.paths.speedAt(plan.rails + route, s + v * 0.4);
		const want = Math.max(Math.min(cap, this.pace(t, stop, s)), 1.5);
		this.people(t, plan.rails + route, want);
		const gap = Math.max(this.lead, 0.05);
		const near =
			REST + Math.max(0, v * 1.4 + (v * (v - this.leadV)) / (2 * Math.sqrt(PULL * BRAKE)));
		let a = PULL * (1 - (v / want) ** 4 - (near / gap) ** 2);
		if (this.lead <= REST + 0.1 && v < 0.3) a = -v / STEP;
		now.tramA[t] = Math.min(Math.max(a, -3, -v / STEP), PULL);
	}

	/** Rings and waits for whoever is on the rails, or will be before it is through. */
	private people(t: number, path: number, want: number): void {
		const { folk, now } = this;
		if (!folk) return;
		const [v, shy] = [now.tramV[t]!, now.tramShy[t]!];
		folk.begin(this.second, TRAM_BRAKES, v, want, this.length[t]!, shy);
		folk.behind(this.lead, this.leadV).pass(path, -now.tramS[t]!);
		now.tramShy[t] = folk.shy(STEP);
		this.see(folk.stop + REST, folk.stopV);
	}

	/** Whether a tram still waits at its terminus because its first stop lies further on. */
	private holds(t: number, s: number): boolean {
		const { begins, wait, halts } = this.plan.runs[this.now.tramRun[t]!]!;
		const gap = halts[0]!.at - wait;
		if (!begins || this.now.tramStop[t] || gap < 1 || s > wait + PAST + 1) return false;
		return this.left(t) > gap / 6 + DWELL + 10;
	}

	/** Seconds until the timetable lets a tram go from its next stop. */
	private left(t: number): number {
		const { now, plan } = this;
		const { after } = plan.runs[now.tramRun[t]!]!;
		return (now.tramZero[t]! - now.clock[0]!) * STEP + (after[now.tramStop[t]!] ?? 0);
	}

	/** Whoever is early rolls more slowly, so that nobody waits long at a stop. */
	private pace(t: number, stop: number | undefined, s: number): number {
		if (stop === undefined || this.now.tramStop[t] === 0) return 40;
		return Math.max((stop - s) / Math.max(this.left(t) - DWELL - 6, 1), SLOW);
	}

	move(t: number): void {
		const { now, plan } = this;
		const route = now.tramRoute[t]!;
		if (route === NOBODY) return;
		const v = now.tramV[t]!;
		now.tramS[t]! += Math.max(v * STEP + 0.5 * now.tramA[t]! * STEP * STEP, 0);
		now.tramV[t] = Math.max(v + now.tramA[t]! * STEP, 0);
		const s = now.tramS[t]!;
		const stands = now.tramV[t]! < 0.2 && now.tramHalt[t]! <= 0;
		now.tramWait[t] = stands ? now.tramWait[t]! + STEP : 0;
		const stops = plan.tramStops[now.tramRun[t]!]!;
		if (now.tramHalt[t]! > 0) {
			now.tramHalt[t]! -= STEP;
			if (now.tramHalt[t]! <= 0) now.tramStop[t]!++;
		} else {
			const stop = stops[now.tramStop[t]!];
			if (
				stop !== undefined &&
				now.tramV[t]! < 0.25 &&
				(stop - s < 1.4 || this.behind(t, stop - s))
			)
				now.tramHalt[t] = this.stand(t);
		}
		const { next } = plan.runs[now.tramRun[t]!]!;
		if (next.length && now.tramStop[t]! >= stops.length) this.turn(t, next);
		else if (s > plan.paths.length[plan.rails + route]! + this.length[t]!) this.leave(t);
	}

	/** Whether a tram at the end of its line stands behind one that waits there to leave: then its
	 * doors open where it is, and it moves up later. */
	private behind(t: number, left: number): boolean {
		const { now, plan } = this;
		const { next, halts, route } = plan.runs[now.tramRun[t]!]!;
		if (!next.length || now.tramStop[t] !== halts.length - 1 || now.tramWait[t]! < SECOND)
			return false;
		// The whole of it has to be on the way it goes on.
		const on = now.tramS[t]! - plan.paths.length[plan.rails + route]! + TAKEN;
		if (left > TAKEN || on < this.length[t]!) return false;
		return next.some((run) => {
			for (let j = 0; j < TRAMS; j++) if (now.tramRun[j] === run && !now.tramStop[j]) return true;
			return false;
		});
	}

	/** Seconds a tram stands at the stop it has just come to. */
	private stand(t: number): number {
		const { now, plan } = this;
		const { begins, halts, next, number } = plan.runs[now.tramRun[t]!]!;
		if (!number) return STEP;
		const quick = QUICK * (0.85 + 0.3 * chance(t, now.tramStop[t]!, 4));
		const last = now.tramStop[t] === halts.length - 1;
		if (last && next.length) return quick;
		const most = begins && now.tramStop[t] === 0 ? HOUR : LONGEST;
		return Math.min(Math.max(this.left(t), quick), most);
	}

	/**
	 * Whoever comes to a terminus first leaves first: when somebody who is due before it is late, the
	 * two change their turns. Otherwise the late one would have to wait behind the one after it.
	 */
	private first(t: number, next: number[]): void {
		const { tramRun, tramThen, tramThenZero } = this.now;
		if (tramThen[t]! === NOBODY) return;
		let late = t;
		for (let j = 0; j < TRAMS; j++) {
			if (tramRun[j] === NOBODY || !next.includes(tramThen[j]!)) continue;
			if (tramThenZero[j]! < tramThenZero[late]!) late = j;
		}
		for (const list of [tramThen, tramThenZero]) [list[t], list[late]] = [list[late]!, list[t]!];
	}

	/** At the end of its line, empty, a tram takes the sign of the next run and goes on from there. */
	private turn(t: number, next: number[]): void {
		const { now, plan } = this;
		const from = now.tramRoute[t]!;
		this.first(t, next);
		const run = now.tramThen[t]! === NOBODY ? next[0]! : now.tramThen[t]!;
		const zero = now.tramThen[t]! === NOBODY ? this.second + 40 : now.tramThenZero[t]! * STEP;
		const s = now.tramS[t]! - plan.paths.length[plan.rails + from]! + TAKEN;
		this.begin(t, run, zero, s);
	}
}
