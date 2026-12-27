// How loud a film is, the way broadcasters and film pages measure it (ITU-R BS.1770: a curve for the
// ear, pauses left out), how high its wave goes between two samples, and one gain that brings a whole
// film to the level the others have.
import { bend } from './bend';
import type { Taken } from './render';

/**
 * What films go out at: loudness in LUFS, the highest peak in decibels under full, and the share of
 * the samples that may be bent for it. One with bells over a still town comes out a little quieter.
 */
export const FILM = { lufs: -16, peak: -1, bent: 0.005 } as const;
/** Decibels a quiet film is lifted at most; a still night must not become a storm of hiss. */
const LIFT = 12;
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));
const from = (d: number) => 10 ** (d / 20);

/** Two filters after each other: the head's shadow, then the ear's deafness to the very low. */
function* heardAs(wave: Float32Array, rate: number): Generator<number> {
	const [k, m] = [1681.9745, 38.135471].map((hz) => Math.tan((Math.PI * hz) / rate)) as [
		number,
		number
	];
	const [q, w, high] = [0.70717524, 0.50032704, from(3.9998439)];
	const mid = high ** 0.49966677;
	const [a, c] = [1 + k / q + k * k, 1 + m / w + m * m];
	const b = [(high + (mid * k) / q + k * k) / a, (2 * (k * k - high)) / a] as const;
	const b2 = (high - (mid * k) / q + k * k) / a;
	const [a1, a2] = [(2 * (k * k - 1)) / a, (1 - k / q + k * k) / a];
	const [c1, c2] = [(2 * (m * m - 1)) / c, (1 - m / w + m * m) / c];
	let [x1, x2, y1, y2, z1, z2] = [0, 0, 0, 0, 0, 0];
	for (const x of wave) {
		const y = b[0] * x + b[1] * x1 + b2 * x2 - a1 * y1 - a2 * y2;
		const z = y - 2 * y1 + y2 - c1 * z1 - c2 * z2;
		[x2, x1, y2, y1, z2, z1] = [x1, x, y1, y, z1, z];
		yield z;
	}
}

/** Loudness of the whole in LUFS: four tenths of a second at a time, pauses left out. */
export function lufsOf(ears: readonly Float32Array[], rate: number): number {
	const step = Math.round(rate / 10);
	const tenths = new Float64Array(Math.max(Math.floor(ears[0]!.length / step), 1));
	for (const ear of ears) {
		let i = 0;
		for (const x of heardAs(ear, rate)) {
			const n = Math.floor(i++ / step);
			if (n < tenths.length) tenths[n]! += x * x;
		}
	}
	const blocks = Array.from({ length: Math.max(tenths.length - 3, 1) }, (_, i) => {
		const four = tenths.subarray(i, i + 4);
		return four.reduce((sum, p) => sum + p, 0) / (four.length * step);
	});
	const loud = (list: readonly number[]) =>
		-0.691 +
		10 * Math.log10(list.reduce((sum, p) => sum + p, 0) / Math.max(list.length, 1) + 1e-12);
	const heard = blocks.filter((p) => loud([p]) > -70);
	const gate = loud(heard) - 10;
	return loud(heard.filter((p) => loud([p]) > gate));
}

const SIDE = 12;
/** What lies a quarter, a half and three quarters of the way between two samples. */
const BETWEEN = [0.25, 0.5, 0.75].map((share) =>
	Float64Array.from({ length: SIDE * 2 }, (_, i) => {
		const x = i - SIDE + 1 - share;
		const window = Math.cos((Math.PI * x) / (2 * SIDE + 1)) ** 2;
		return ((Math.sin(Math.PI * x) / (Math.PI * x)) * window) as number;
	})
);

function topOf(ears: readonly Float32Array[]): number {
	let most = 0;
	for (const ear of ears) for (const x of ear) most = Math.max(most, Math.abs(x));
	return most;
}

/** The highest point of the wave, also between samples, in decibels against full. */
export function peakOf(ears: readonly Float32Array[]): number {
	const most = topOf(ears);
	const near = most * 0.6;
	let top = most;
	for (const ear of ears)
		for (let i = SIDE; i < ear.length - SIDE; i++) {
			if (Math.abs(ear[i]!) < near && Math.abs(ear[i + 1]!) < near) continue;
			for (const weights of BETWEEN) {
				let sum = 0;
				for (let k = 0; k < weights.length; k++) sum += weights[k]! * ear[i - SIDE + 1 + k]!;
				top = Math.max(top, Math.abs(sum));
			}
		}
	return db(top);
}

/** Share of the samples that are bent because they were too high; above half a percent one hears it. */
export function bentOf(ears: readonly Float32Array[], full = 1): number {
	let [bent, all] = [0, 0];
	for (const ear of ears) {
		all += ear.length;
		for (const x of ear) if (Math.abs(x) > 0.5 * full) bent++;
	}
	return bent / Math.max(all, 1);
}

/** The height that only this share of the samples goes over. */
function heightOf(ears: readonly Float32Array[], share: number): number {
	const STEPS = 8192;
	const [counts, most] = [new Float64Array(STEPS), 1e-9 + topOf(ears) * 1.0001];
	for (const ear of ears) for (const x of ear) counts[Math.floor((Math.abs(x) / most) * STEPS)]!++;
	let rest = share * ears.length * ears[0]!.length;
	let at = STEPS;
	while (at > 0 && rest >= counts[at - 1]!) rest -= counts[--at]!;
	return (at / STEPS) * most;
}

export type Level = { lufs: number; peak: number; gain: number; bent: number };

/** One gain for the whole film, and the last few peaks bent under the top. */
export function levelled(open: Taken, rate: number): Taken & Level {
	const { lufs, peak } = FILM;
	const top = from(peak);
	const ears = [open.left, open.right];
	// Whatever is higher than half of the top is bent, see bend.ts.
	const most = Math.min(LIFT, db((0.5 * top) / heightOf(ears, FILM.bent)));
	const bring = (gain: number) =>
		ears.map((ear) => ear.map((x) => top * bend((gain * x) / top))) as [Float32Array, Float32Array];
	let gain = Math.min(lufs - lufsOf(ears, rate), most);
	let out = bring(from(gain));
	// Bent peaks take a little loudness with them.
	const lost = lufs - lufsOf(out, rate);
	if (lost > 0.1 && gain < most) out = bring(from((gain = Math.min(gain + lost, most))));
	const over = Math.min(from(peak - peakOf(out)), 1);
	if (over < 1) for (const ear of out) for (let i = 0; i < ear.length; i++) ear[i]! *= over;
	const [left, right] = out;
	const now = { lufs: lufsOf(out, rate), peak: peakOf(out), gain, bent: bentOf(out, top * over) };
	return { left, right, near: open.near, ...now };
}
