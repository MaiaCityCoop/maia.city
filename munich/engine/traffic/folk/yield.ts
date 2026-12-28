// Whoever drives lets people cross: it looks at every crossing on its way, reckons when its nose and
// its tail will be there, and stops in front of the first one that is not free in between. Trams have
// the right of way instead: they say when they will be there, and stop only for whoever is on the
// rails already. A gap that lasts until 37 metres are over it never comes where many people walk, so
// a bus or a car that has waited for one for some time is let through in the same way.
import type { Paths, Spot } from '../network/paths';
import type { Folk, Moment } from '.';

/** Metres between the bumper and the first step of somebody who crosses. */
const BEFORE = 0.9;
/** Crossings with less than a vehicle between them are passed in one go, up to so many metres. */
const TOGETHER = 18;
/** Seconds that a crossing has to be free before the nose comes and after the tail has gone. */
const EARLY = 0.6;
const LATE = 0.4;
/** Seconds that somebody may stand on a crossing who drives into a queue. */
const QUEUE = 30;
/** Seconds before it comes from which on people look out for whoever has the right of way: a wide
 * street takes them ten. */
const SEEN = 14;
/** Seconds of driving for which whoever has been let through goes on having the right of way. */
const LET = 10;
/** Seconds of standing after which a car or a bus waits only for those who are on the crossing: else
 * it might wait for people who wait for somebody behind it. */
const STUCK = 60;
/** Metres in front of whatever stands beyond which no nose ever comes. */
const REST = 1.5;
/** Metres in front of the walker where one stops. Beside them nothing is kept: whoever waits at the
 * edge of a platform is as close to the train as they may be. */
const SHORT = 1.6;

/** What braking somebody plans with, what still works when somebody is suddenly there, half the
 * breadth, and the seconds one waits for people until they let one pass. */
export type Brakes = { pull: number; soft: number; hard: number; half: number; waits: number };
export const CAR_BRAKES: Brakes = { pull: 1.8, soft: 2, hard: 5.5, half: 1, waits: 12 };
export const BUS_BRAKES: Brakes = { pull: 1, soft: 1.2, hard: 4, half: 1.3, waits: 6 };
export const TRAM_BRAKES: Brakes = { pull: 1, soft: 1.1, hard: 2.6, half: 1.2, waits: 0 };

/** The walker, or the car somebody drives: where, which way and how fast, and half its size. */
export type Walker = {
	x: number;
	z: number;
	fx: number;
	fz: number;
	v: number;
	half: number;
	wide: number;
};

const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

export class Yield {
	/** Whoever walks through the city by themselves, told by the world; nobody foresees their way. */
	walker: Walker | null = null;
	/** Metres from the nose to where it has to stop, or more than anybody looks ahead, and how fast
	 * whatever is there goes the same way. */
	stop = Infinity;
	stopV = 0;
	private brakes = CAR_BRAKES;
	private v = 0;
	private length = 0;
	private lead = 0;
	private queue = false;
	private waited = 0;
	private now = 0;
	private far = 0;
	private top = 0;
	private hold = 0;
	private end = 0;
	/** The crossings it stands or drives on. */
	private readonly under: number[] = [];

	constructor(
		/** Null where nobody is on foot but the walker. */
		private readonly folk: Folk | null,
		private readonly paths: Paths
	) {}

	/** The same people without the walker, for whoever reckons ahead in a copy: only they are foreseen. */
	foreseen(now: Moment): Yield {
		return new Yield(this.folk?.among(now) ?? null, this.paths);
	}

	/** Who waits for whom, before a step of the traffic and after it. */
	look(): void {
		this.folk?.waiting.look();
	}
	step(): void {
		this.folk?.waiting.step();
	}

	/** Everybody who is out in an hour. */
	at(hour: number): void {
		this.folk?.at(hour);
	}

	/** Begins with somebody who drives, at a second of the clock; then come the paths in front. */
	begin(
		now: number,
		brakes: Brakes,
		v: number,
		want: number,
		length: number,
		waited: number
	): this {
		this.now = now;
		this.brakes = brakes;
		this.v = v;
		this.length = length;
		this.waited = waited;
		this.stop = Infinity;
		this.stopV = 0;
		this.far = (v * v) / (2 * brakes.soft) + v + 6;
		this.top = Math.max(want, 1.5);
		this.hold = this.end = -Infinity;
		this.under.length = 0;
		return this;
	}

	/** Whatever is in front of it already: how many metres, and how fast that goes. */
	behind(lead: number, leadV: number): this {
		this.lead = lead;
		this.queue = leadV < 3;
		if (lead < 25) this.top = Math.max(Math.min(this.top, leadV + 1.5), 1.5);
		return this;
	}

	/** How long it has stood for people by now. Whoever is let through keeps the right of way for a
	 * while, or the next to come would stop it again before it is over. */
	shy(step: number): number {
		const { waited } = this;
		const { waits } = this.brakes;
		const more = waited + step;
		if (this.v <= 1 && this.stop < 1)
			return waits && waited < waits && more >= waits ? waits + LET : more;
		if (waits && waited >= waits)
			return waited > waits + step ? Math.min(waited, waits + LET) - step : 0;
		return this.v > 1 ? 0 : waited;
	}

	/** Seconds until the nose is `d` metres further on. */
	private when(d: number): number {
		if (d <= 0) return 0;
		const { v, top } = this;
		const a = this.brakes.pull * 0.75;
		if (v >= top) return d / v;
		const gain = (top * top - v * v) / (2 * a);
		if (d < gain) return (Math.sqrt(v * v + 2 * a * d) - v) / a;
		return (top - v) / a + (d - gain) / top;
	}

	/** Looks at a path that begins `left` metres in front of the nose. False when there is no need
	 * to look any further. */
	pass(path: number, left: number): boolean {
		// Cars know of the walker by the bars across their lanes (move/street.ts).
		if (this.walker && this.brakes !== CAR_BRAKES) this.meet(path, left);
		const { folk, v, length, far, now } = this;
		if (!folk) return true;
		this.over(folk, path, left);
		if (this.waited >= this.brakes.waits) return this.goes(folk, path, left);
		const { from, p0, p1 } = folk.on;
		const room = (v * v) / (2 * this.brakes.hard);
		for (let k = folk.first(path, -left); k < from[path + 1]!; k++) {
			const [d0, d1] = [left + p0[k]!, left + p1[k]!];
			if (d0 > far) return false;
			// Whoever is on it already goes on: it is free the soonest that way.
			if (d0 < 0.15) continue;
			if (d0 > this.end + length + 0.6 || d1 - this.hold > TOGETHER) this.hold = d0;
			this.end = Math.max(this.end, d1);
			if (this.hold < room) {
				if (d0 < room) continue;
				this.hold = d0;
			}
			const stands = this.queue && this.lead < d1 + length + 1;
			const soon = now + this.when(d0) - EARLY;
			const late = now + this.when(d1 + length) + (stands ? QUEUE : LATE);
			if (!folk.busy(k, soon, late)) continue;
			this.halt(this.hold - BEFORE, 0);
			return false;
		}
		return true;
	}

	/** Where its tail still is: a path that begins so many metres in front of the nose. */
	tail(path: number, left: number): void {
		if (this.folk) this.over(this.folk, path, left);
	}

	/** Nobody walks into what is on a crossing already, whether it drives or stands there. */
	private over(folk: Folk, path: number, left: number): void {
		const { from, p0 } = folk.on;
		for (let k = folk.first(path, -left - this.length); k < from[path + 1]!; k++) {
			if (left + p0[k]! >= 0.15) return;
			this.under.push(k);
			folk.waiting.claim(k, 0);
		}
	}

	/** Whether it is the turn of those who have waited for long at a crossing. Nobody can go while it
	 * stands in their way itself, as on a stretch along which they walk. */
	private last(folk: Folk, k: number): boolean {
		const { loop } = folk.on;
		const { edge } = folk.rounds;
		if (!this.brakes.waits || this.waited > STUCK || !folk.waiting.tired(k)) return false;
		return !this.under.some((j) => loop[j] === loop[k] && edge[j] === edge[k]);
	}

	/** With the right of way: tells people on foot when it comes, and stops for whoever has set out.
	 * A bus or a car stops for those too who have waited for too many of them. */
	private goes(folk: Folk, path: number, left: number): boolean {
		const { v, length, far, now, brakes } = this;
		const { from, p0, p1 } = folk.on;
		const room = (v * v) / (2 * brakes.hard);
		for (let k = folk.first(path, -left); k < from[path + 1]!; k++) {
			const [d0, d1] = [left + p0[k]!, left + p1[k]!];
			if (d0 < 0.15) continue;
			// Behind something that stands it does not come yet: a red light, its stop, another one.
			if (this.queue && d0 > this.lead - REST) return false;
			const soon = this.when(d0);
			if (soon > SEEN) return false;
			const last = d0 > room && this.last(folk, k);
			if (!last) folk.waiting.claim(k, soon);
			if (d0 > far) continue;
			const late = this.when(d1 + length) + LATE;
			// The stop of a tram or a bus may lie so that its tail is over a crossing meanwhile: it would
			// never get there if it waited until nobody comes.
			const clear = brakes === CAR_BRAKES && this.waited < STUCK;
			const stands = clear && this.queue && this.lead < d1 + length + 1;
			const free = !last && !folk.across(k, soon - EARLY, late);
			if (free && !(stands && folk.busy(k, now + soon, now + QUEUE))) continue;
			this.halt(d0 - BEFORE, 0);
			return false;
		}
		return true;
	}

	private halt(at: number, v: number): void {
		if (at >= this.stop) return;
		this.stop = Math.max(at, 0);
		this.stopV = v;
	}

	/** The walker on this path in front of the nose, where they are and where the next second takes
	 * them: whoever waits at the edge of a platform stops nobody, whoever steps off it does. */
	private meet(path: number, left: number): void {
		const { paths, far, brakes } = this;
		const { x, z, fx, fz, v, half, wide } = this.walker!;
		const end = Math.min(paths.length[path]!, far - left);
		const near = (brakes.half + Math.max(wide, half * 0.6)) ** 2;
		const [nx, nz] = [x + fx * v, z + fz * v];
		for (let s = Math.max(-left, 0); s < end; s += 1) {
			paths.at(path, s, spot);
			const d = (spot.x - x) ** 2 + (spot.z - z) ** 2;
			// As far away as the walker is, so far there is nothing to find.
			if (d > 900) s += Math.sqrt(d) - 20;
			else if (d < near || (spot.x - nx) ** 2 + (spot.z - nz) ** 2 < near) {
				this.halt(left + s - SHORT, Math.max(fx * spot.dx + fz * spot.dz, 0) * v);
				return;
			}
		}
	}
}
