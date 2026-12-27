// A flight from one place on the water to another: a run over the surface, a climb over the trees,
// a round over the park, a long glide, feet first into the water. The way is a smooth curve through
// a few places; each bird of a flock flies it a little later and a little to the side.
import type { Act } from '../birds/acts';
import type { Body, Pt } from './flock';

export type Flight = {
	/** Places it passes, with metres over the water. */
	over: readonly (readonly [x: number, z: number, up: number])[];
	/** Seconds from the first step of the run to the last of the slide. */
	lasts: number;
	/** Metres beside and behind the one before it. */
	beside: number;
};
export type Leap = { go: (b: Body, t: number, dt: number) => Act };

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
/** Seconds of getting up to speed, and of coming down from it. */
const UP = 4.5;
const DOWN = 7;
/** Metres it runs over the water before the feet leave it, and slides at the end. */
const RUN = 7;
const SLIDE = 5;
const FINE = 24;

type Way = { at: Float64Array; far: Float64Array; count: number };

/** The curve through the places, measured, so that it can be asked for metres. */
function wayOf(points: readonly (readonly [number, number, number])[]): Way {
	const n = (points.length - 1) * FINE + 1;
	const at = new Float64Array(n * 3);
	const far = new Float64Array(n);
	const p = (i: number, k: number) => points[Math.min(Math.max(i, 0), points.length - 1)]![k]!;
	for (let j = 0; j < n; j++) {
		const i = Math.min(Math.floor(j / FINE), points.length - 2);
		const t = j / FINE - i;
		for (let k = 0; k < 3; k++) {
			const [a, b, c, d] = [p(i - 1, k), p(i, k), p(i + 1, k), p(i + 2, k)];
			at[j * 3 + k] =
				b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
		}
		if (j) {
			const [x, z] = [at[j * 3]! - at[j * 3 - 3]!, at[j * 3 + 1]! - at[j * 3 - 2]!];
			far[j] = far[j - 1]! + Math.hypot(x, z);
		}
	}
	return { at, far, count: n };
}

/** Share of the whole way gone after a share of the time, for a flight that starts and ends slow. */
function share(t: number, lasts: number): number {
	// The integral of a speed that ramps up over UP seconds, holds, and ramps down over DOWN.
	const ramp = (u: number, over: number) => (u < over ? (u * u) / (2 * over) : u - over / 2);
	const whole = lasts - UP / 2 - DOWN / 2;
	const left = lasts - t;
	return left > DOWN ? ramp(t, UP) / whole : 1 - (left * left) / (2 * DOWN) / whole;
}

export function aloft(b: Body, plan: Flight, to: Pt, i: number, lasts: number): Leap {
	const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * plan.beside;
	const back = Math.sqrt(i) * 0.9;
	const last = plan.over[plan.over.length - 1]!;
	const a = Math.atan2(to[1] - last[1], to[0] - last[0]);
	// Down beside the others, the last ones a little short of the first.
	const end = [
		to[0] - Math.sin(a) * side * 0.8 - Math.cos(a) * back,
		to[1] + Math.cos(a) * side * 0.8 - Math.sin(a) * back
	] as const;
	const way = wayOf([
		[b.x, b.z, 0],
		...plan.over.map(([x, z, up]) => [x, z, up] as const),
		[end[0], end[1], 0]
	]);
	const long = way.far[way.count - 1]!;
	let j = 0;
	const go = (o: Body, t: number, dt: number): Act => {
		const s = share(t, lasts) * long;
		while (j < way.count - 2 && way.far[j + 1]! < s) j++;
		const f = Math.min((s - way.far[j]!) / Math.max(way.far[j + 1]! - way.far[j]!, 1e-6), 1);
		const read = (k: number) => way.at[j * 3 + k]! * (1 - f) + way.at[j * 3 + 3 + k]! * f;
		const [dx, dz] = [way.at[j * 3 + 3]! - way.at[j * 3]!, way.at[j * 3 + 4]! - way.at[j * 3 + 1]!];
		const l = Math.hypot(dx, dz) || 1;
		// Beside the leader in the air, on its own line at both ends.
		const off = side * smooth(10, 60, s) * smooth(0, 50, long - s);
		const [x, z] = [read(0) - (dz / l) * off, read(1) + (dx / l) * off];
		const moved = Math.hypot(x - o.x, z - o.z);
		o.vx = (x - o.x) / dt;
		o.vz = (z - o.z) / dt;
		o.x = x;
		o.z = z;
		const swing = Math.atan2(dx, -dz) - o.heading;
		const turn = swing - Math.round(swing / (Math.PI * 2)) * Math.PI * 2;
		o.heading = t < 1.2 ? o.heading + turn * smooth(0, 1.2, t) * 0.4 : o.heading + turn * 0.7;
		o.gone += moved;
		// The water carries it at both ends.
		o.up =
			Math.max(read(2), 0) * smooth(RUN * 0.6, RUN + 16, s) * smooth(SLIDE, SLIDE + 14, long - s);
		return s < RUN ? 'run' : long - s < 34 ? 'land' : 'fly';
	};
	return { go };
}
