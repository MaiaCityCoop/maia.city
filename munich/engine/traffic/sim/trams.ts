// The trams: they run to their own rules on their own rails, wait at stops, obey the lights, and
// everybody else gives way to them, as in Munich.
import { type Contact, pathAt, trackAt } from '../network/contacts';
import type { Plan } from '../network/plan';
import { GREEN, RED } from '../network/signals';
import { type Bars, JOIN, SHUT } from './bars';
import { chance, tramLength } from './kinds';
import { type State, TRAMS } from './state';
import { STEP } from './cars';

const PULL = 1;
const BRAKE = 1.1;
const REST = 2;
const SIGHT = 90;
/** Seconds at a stop, and out of sight at the end of the line. */
const DWELL = 25;
const TURN = 20;
/** A tram stops with its nose a little past the middle of the stop. */
const PAST = 8;

export class Trams {
	readonly length = new Float32Array(TRAMS);
	readonly sections = new Uint8Array(TRAMS);
	/** Metres in front of each tram that others keep free. */
	private readonly sweep = new Float32Array(TRAMS);
	/** Lanes that start at the edge of the drawn world. */
	private readonly doors: Set<number>;
	private lead = 0;
	private leadV = 0;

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
	}

	/** Spreads the trams over their lines: each second route is the other direction of the first. */
	place(): void {
		const { now, plan } = this;
		const lines = plan.routes.length;
		for (let t = 0; t < TRAMS; t++) {
			const r = t % lines;
			const path = plan.rails + r;
			const share = t < lines ? 0.12 + 0.5 * chance(t, 21) : 0.68 + 0.3 * chance(t, 22);
			now.tramRoute[t] = r;
			now.tramS[t] = plan.paths.length[path]! * share;
			now.tramV[t] = 0;
			for (let tries = 0; tries < 40 && this.touches(t); tries++) now.tramS[t]! += 45;
			now.tramStop[t] = this.nextStop(r, now.tramS[t]!);
		}
	}

	private touches(t: number): boolean {
		const { now } = this;
		for (let j = 0; j < t; j++) {
			if (now.tramRoute[j] === now.tramRoute[t]) {
				if (Math.abs(now.tramS[j]! - now.tramS[t]!) < 90) return true;
				continue;
			}
			for (const c of this.plan.byRoute[now.tramRoute[t]!]!) {
				if (c.path !== this.plan.rails + now.tramRoute[j]!) continue;
				const here = now.tramS[t]! > c.t0 - 50 && now.tramS[t]! - this.length[t]! < c.t1 + 50;
				const there = now.tramS[j]! > c.p0 && now.tramS[j]! - this.length[j]! < c.p1;
				if (!here || !there) continue;
				if (!c.same || Math.abs(trackAt(c, now.tramS[j]!) - now.tramS[t]!) < 90) return true;
			}
		}
		return false;
	}

	private nextStop(route: number, s: number): number {
		const stops = this.plan.tramStops[route]!;
		let i = 0;
		while (i < stops.length && stops[i]! + PAST < s + 1) i++;
		return i;
	}
	private colourAt(gate: { junction: number; turn: number }): number {
		if (gate.turn < 0) return GREEN;
		return this.plan.signals.colour(gate.junction, gate.turn, this.now.clock[0]! * STEP);
	}

	/** Tells everybody else where trams are and where they are about to be. */
	announce(): void {
		const { now, plan, bars } = this;
		bars.clear();
		for (let t = 0; t < TRAMS; t++) {
			const route = now.tramRoute[t]!;
			const s = now.tramS[t]!;
			const v = now.tramV[t]!;
			let ahead = v > 0.5 || now.tramA[t]! > 0 ? Math.max(12, v * 3.4 + 9) : 0;
			if (now.tramHalt[t]! > 3) ahead = 0;
			for (const g of plan.gates[route]!)
				if (g.at > s && g.at < s + ahead && this.colourAt(g) !== GREEN) ahead = g.at - s;
			this.sweep[t] = ahead;
			const tail = s - this.length[t]!;
			for (const c of plan.byRoute[route]!) {
				if (c.t0 > s + ahead) break;
				if (c.t1 < tail - 1 || c.path >= plan.rails) continue;
				if (!c.same) bars.put(c.path, c.p0, SHUT);
				else if (s > c.t0) {
					const back = Math.max(pathAt(c, Math.max(tail, c.t0)), 0);
					bars.put(c.path, back, v);
				} else if (c.p0 > 3) bars.put(c.path, c.p0, JOIN);
				else if (this.doors.has(c.path)) bars.put(c.path, 0, JOIN);
			}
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

	/** Other trams on the same rails, on rails that join, or crossing. */
	private others(t: number): void {
		const { now, plan } = this;
		const route = now.tramRoute[t]!;
		const s = now.tramS[t]!;
		for (let j = 0; j < TRAMS; j++) {
			if (j === t) continue;
			const [sj, vj] = [now.tramS[j]!, now.tramV[j]!];
			const tail = sj - this.length[j]!;
			if (now.tramRoute[j] === route) {
				if (tail > s - 5) this.see(tail - s, vj);
				continue;
			}
			const path = plan.rails + now.tramRoute[j]!;
			for (const c of plan.byRoute[route]!) {
				if (c.t0 > s + SIGHT) break;
				if (c.path !== path || c.t1 < s) continue;
				if (sj > c.p0 && tail < c.p1) {
					if (!c.same) this.see(c.t0 - 1.5 - s, 0);
					else if (trackAt(c, Math.max(tail, c.p0)) > s - 5 && (s < c.t0 || sj > s - c.t0 + c.p0))
						this.see(trackAt(c, Math.max(tail, c.p0)) - s, vj);
				} else if (j < t && s < c.t0 && sj <= c.p0 && sj + this.sweep[j]! > c.p0 && c.t0 - s < 40)
					this.see(c.t0 - 1.5 - s, 0);
			}
		}
	}

	decide(t: number): void {
		const { now, plan } = this;
		const route = now.tramRoute[t]!;
		const s = now.tramS[t]!;
		const v = now.tramV[t]!;
		this.lead = SIGHT;
		this.leadV = 40;
		for (const c of plan.byRoute[route]!) {
			if (c.t0 > s + SIGHT) break;
			if (c.t1 >= s && c.path < plan.rails) this.cars(s, c);
		}
		this.others(t);
		for (const g of plan.gates[route]!) {
			const left = g.at - s;
			if (left < 0 || left > SIGHT) continue;
			const colour = this.colourAt(g);
			if (colour === RED || (colour !== GREEN && (v * v) / 2.6 < left))
				this.see(left + REST - 0.5, 0);
		}
		const stop = plan.tramStops[route]![now.tramStop[t]!];
		if (stop !== undefined) this.see(stop + PAST - s + REST, 0);
		if (now.tramHalt[t]! > 0) this.see(0, 0);
		const want = Math.max(plan.paths.speedAt(plan.rails + route, s + v * 0.4), 1.5);
		const gap = Math.max(this.lead, 0.05);
		const near =
			REST + Math.max(0, v * 1.4 + (v * (v - this.leadV)) / (2 * Math.sqrt(PULL * BRAKE)));
		let a = PULL * (1 - (v / want) ** 4 - (near / gap) ** 2);
		if (this.lead <= REST + 0.1 && v < 0.3) a = -v / STEP;
		now.tramA[t] = Math.min(Math.max(a, -3, -v / STEP), PULL);
	}

	move(t: number): void {
		const { now, plan } = this;
		const route = now.tramRoute[t]!;
		const v = now.tramV[t]!;
		now.tramS[t]! += Math.max(v * STEP + 0.5 * now.tramA[t]! * STEP * STEP, 0);
		now.tramV[t] = Math.max(v + now.tramA[t]! * STEP, 0);
		const s = now.tramS[t]!;
		if (now.tramHalt[t]! > 0) {
			now.tramHalt[t]! -= STEP;
			if (now.tramHalt[t]! <= 0) now.tramStop[t]!++;
		} else {
			const stop = plan.tramStops[route]![now.tramStop[t]!];
			if (stop !== undefined && now.tramV[t]! < 0.25 && stop + PAST - s < 1.4)
				now.tramHalt[t] = DWELL * (0.85 + 0.3 * chance(t, now.tramStop[t]!, 4));
		}
		if (s > plan.paths.length[plan.rails + route]! + this.length[t]! + TURN * 6) this.turn(t);
	}

	/** At the end of the line a tram comes back as the other direction, once the track is free. */
	private turn(t: number): void {
		const { now } = this;
		const back = now.tramRoute[t]! ^ 1;
		for (let j = 0; j < TRAMS; j++)
			if (j !== t && now.tramRoute[j] === back && now.tramS[j]! - this.length[j]! < 60) return;
		now.tramRoute[t] = back;
		now.tramS[t] = 0;
		now.tramStop[t] = this.nextStop(back, 0);
	}
}
