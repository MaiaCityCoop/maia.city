// Where a bird is at a second, read from a table made once: place, heading and metres gone, every
// two fifths of a second around a loop of eight minutes. So a flock is a plain function of time; a
// film may ask for any second, and nothing has to be simulated while the lake is on the screen.
export const LOOP = 480;
export const STEP = 0.4;
export const SAMPLES = LOOP / STEP;
/** x, z, height of what it stands or floats on, heading, metres gone, 1 afloat. */
export const PER_SAMPLE = 6;

export type Track = {
	at: Float32Array;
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
	const [a, b, c, d] = [i0 * PER_SAMPLE, i1 * PER_SAMPLE, i2 * PER_SAMPLE, i3 * PER_SAMPLE];
	out.x = curve(at[a]!, at[b]!, at[c]!, at[d]!, t);
	out.z = curve(at[a + 1]!, at[b + 1]!, at[c + 1]!, at[d + 1]!, t);
	out.y = curve(at[a + 2]!, at[b + 2]!, at[c + 2]!, at[d + 2]!, t);
	out.rise = slope(at[a + 2]!, at[b + 2]!, at[c + 2]!, at[d + 2]!, t) / STEP;
	// Headings are kept without jumps inside the loop; over its end the shorter way round counts.
	const swing = at[c + 3]! - at[b + 3]!;
	const turn = swing - Math.round(swing / (Math.PI * 2)) * Math.PI * 2;
	out.heading = at[b + 3]! + turn * t;
	out.swing = turn / STEP;
	const lap = (k: number, i: number) =>
		at[k + 4]! + (i < i1 ? round : 0) - (i > i1 && k === a ? round : 0);
	const [g0, g1, g2, g3] = [lap(a, i0 > i1 ? i0 : i1), at[b + 4]!, lap(c, i2), lap(d, i3)];
	out.gone = curve(g0, g1, g2, g3, t);
	out.speed = Math.max(slope(g0, g1, g2, g3, t) / STEP, 0);
	out.afloat = at[b + 5]! + (at[c + 5]! - at[b + 5]!) * t;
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
