// Whoever drives lets people cross: it looks at every crossing on its way, reckons when its nose and
// its tail will be there, and stops in front of the first one that is not free in between.
import type { Paths, Spot } from '../network/paths';
import type { Folk } from '.';

/** Metres between the bumper and the first step of somebody who crosses. */
const BEFORE = 0.9;
/** Crossings with less than a vehicle between them are passed in one go, up to so many metres. */
const TOGETHER = 18;
/** Seconds that a crossing has to be free before the nose comes and after the tail has gone. */
const EARLY = 0.6;
const LATE = 0.4;
/** Seconds that somebody may stand on a crossing who drives into a queue. */
const QUEUE = 30;
/** Seconds of waiting after which each crossing counts by itself: a gap in all of them at once may
 * never come where many people walk. */
const PATIENT = 20;
/** Metres in front of the walker where one stops. Beside them nothing is kept: whoever waits at the
 * edge of a platform is as close to the train as they may be. */
const SHORT = 1.6;

/** What braking somebody plans with, and what still works when somebody is suddenly there. */
export type Brakes = { pull: number; soft: number; hard: number; half: number };
export const CAR_BRAKES: Brakes = { pull: 1.8, soft: 2, hard: 5.5, half: 1 };
export const BUS_BRAKES: Brakes = { pull: 1, soft: 1.2, hard: 4, half: 1.3 };
export const TRAM_BRAKES: Brakes = { pull: 1, soft: 1.1, hard: 2.6, half: 1.2 };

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

	constructor(
		/** Null where nobody is on foot but the walker. */
		private readonly folk: Folk | null,
		private readonly paths: Paths
	) {}

	/** The same people without the walker, for whoever reckons ahead: only they are foreseen. */
	foreseen(): Yield {
		return new Yield(this.folk, this.paths);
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
		return this;
	}

	/** Whatever is in front of it already: how many metres, and how fast that goes. */
	behind(lead: number, leadV: number): this {
		this.lead = lead;
		this.queue = leadV < 3;
		if (lead < 25) this.top = Math.max(Math.min(this.top, leadV + 1.5), 1.5);
		return this;
	}

	/** How long it has stood for people by now. */
	shy(step: number): number {
		if (this.v > 1) return 0;
		return this.stop < 1 ? this.waited + step : this.waited;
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
		const { folk, v, length, waited, far, now } = this;
		if (!folk) return true;
		const { from, p0, p1 } = folk.on;
		const long = waited > PATIENT ? 4 : TOGETHER;
		const apart = waited > PATIENT ? 0.5 : length + 0.6;
		const room = (v * v) / (2 * this.brakes.hard);
		for (let k = folk.first(path, -left); k < from[path + 1]!; k++) {
			const [d0, d1] = [left + p0[k]!, left + p1[k]!];
			if (d0 > far) return false;
			// Whoever is on it already goes on: it is free the soonest that way.
			if (d0 < 0.15) continue;
			if (d0 > this.end + apart || d1 - this.hold > long) this.hold = d0;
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
