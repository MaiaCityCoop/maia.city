// Where a bird is at a second, read from a table made once: place, heading and metres gone, every
// two fifths of a second around a loop of eight minutes. So a flock is a plain function of time; a
// film may ask for any second, and nothing has to be simulated while the lake is on the screen.
export const LOOP = 480;
export const STEP = 0.4;
export const SAMPLES = LOOP / STEP;
/** x, z, height of what it stands or floats on, heading, metres gone, 1 afloat. */
export const PER_SAMPLE = 6;

/** Such a table in two bytes a number: how far each lies between the least and the most of its kind.
 * Two hundred birds held six megabytes; this is a third of that, and off by millimetres. */
export type Kept = { list: Uint16Array; from: Float64Array; step: Float64Array };

export function kept(at: Float32Array): Kept {
	const from = new Float64Array(PER_SAMPLE).fill(Infinity);
	const to = new Float64Array(PER_SAMPLE).fill(-Infinity);
	at.forEach((v, k) => {
		const n = k % PER_SAMPLE;
		from[n] = Math.min(from[n]!, v);
		to[n] = Math.max(to[n]!, v);
	});
	const step = to.map((most, n) => (most - from[n]!) / 65535);
	const list = Uint16Array.from(at, (v, k) => {
		const n = k % PER_SAMPLE;
		return step[n] ? Math.round((v - from[n]!) / step[n]!) : 0;
	});
	return { list, from, step };
}

/** Number `n` of a sample. */
export const told = ({ list, from, step }: Kept, sample: number, n: number): number =>
	from[n]! + list[sample * PER_SAMPLE + n]! * step[n]!;

export type Track = {
	at: Kept;
	/** Metres gone in one whole loop, so that the feet go on where the loop ends. */
	round: number;
	/** When each act begins, in order, and which it is; the first begins at 0. */
	from: Float32Array;
	doing: Uint8Array;
};

export type Here = {
	x: number;
	z: number;
	y: number;
	heading: number;
	gone: number;
	speed: number;
	/** Metres a second it climbs, and radians a second it turns. */
	rise: number;
	swing: number;
	afloat: number;
	/** The act now, the one before it, seconds since the change and seconds it lasts. */
	doing: number;
	before: number;
	since: number;
	lasts: number;
};
export const newHere = (): Here => ({
	...{ x: 0, z: 0, y: 0, heading: 0, gone: 0, speed: 0, rise: 0, swing: 0, afloat: 0 },
	...{ doing: 0, before: 0, since: 0, lasts: 1 }
});

const loopOf = (time: number) => time - Math.floor(time / LOOP) * LOOP;

/** A smooth curve through four samples, a step apart. */
const curve = (a: number, b: number, c: number, d: number, t: number) =>
	b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
const slope = (a: number, b: number, c: number, d: number, t: number) =>
	0.5 * (c - a + t * (2 * (2 * a - 5 * b + 4 * c - d) + t * 3 * (3 * (b - c) + d - a)));

export function whereIs(track: Track, time: number, out: Here): Here {
	const { at, round } = track;
	const now = loopOf(time);
	const s = now / STEP;
	const i1 = Math.floor(s) % SAMPLES;
	const t = s - Math.floor(s);
	const i0 = (i1 + SAMPLES - 1) % SAMPLES;
	const i2 = (i1 + 1) % SAMPLES;
	const i3 = (i1 + 2) % SAMPLES;
	const along = (n: number) =>
		curve(told(at, i0, n), told(at, i1, n), told(at, i2, n), told(at, i3, n), t);
	out.x = along(0);
	out.z = along(1);
	out.y = along(2);
	out.rise = slope(told(at, i0, 2), told(at, i1, 2), told(at, i2, 2), told(at, i3, 2), t) / STEP;
	// Headings are kept without jumps inside the loop; over its end the shorter way round counts.
	const heading = told(at, i1, 3);
	const swing = told(at, i2, 3) - heading;
	const turn = swing - Math.round(swing / (Math.PI * 2)) * Math.PI * 2;
	out.heading = heading + turn * t;
	out.swing = turn / STEP;
	const g0 = told(at, i0, 4) - (i0 > i1 ? round : 0);
	const g1 = told(at, i1, 4);
	const g2 = told(at, i2, 4) + (i2 < i1 ? round : 0);
	const g3 = told(at, i3, 4) + (i3 < i1 ? round : 0);
	out.gone = curve(g0, g1, g2, g3, t);
	out.speed = Math.max(slope(g0, g1, g2, g3, t) / STEP, 0);
	const afloat = told(at, i1, 5);
	out.afloat = afloat + (told(at, i2, 5) - afloat) * t;
	actAt(track, now, out);
	return out;
}

function actAt({ from, doing }: Track, now: number, out: Here): void {
	let low = 0;
	let high = from.length - 1;
	while (low < high) {
		const mid = (low + high + 1) >> 1;
		if (from[mid]! <= now) low = mid;
		else high = mid - 1;
	}
	const next = low + 1 < from.length ? from[low + 1]! : LOOP;
	out.doing = doing[low]!;
	out.before = doing[(low + doing.length - 1) % doing.length]!;
	out.since = now - from[low]!;
	out.lasts = next - from[low]!;
}
