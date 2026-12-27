// Where a body is at any moment of what it does: between the moments of moments.ts lies a smooth
// line, and who walks, runs, stands or sits goes round without an end. The worker of a game works
// this out once, as a table; the page only reads it (reel.ts).
import { footAt } from '../../engine/people/motion/gait';
import { type ClipName, CLIPS, ROUND } from '../door/contract';
import { flat, type Moment, ONCE, type Once, READY, SIT, STAND, type V3 } from './moments';
import { NUMBERS, type Reel, STRIDE } from './reel';

export const longOf = (clip: ClipName): number => ONCE[clip]?.long ?? Number.POSITIVE_INFINITY;

/** Lies on a curve through all rows, so that nothing stops between two of them. */
function between({ at, rows }: Once, t: number, out: Float64Array): void {
	let i = 0;
	while (i + 2 < at.length && t > at[i + 1]!) i++;
	const [a, b] = [at[i]!, at[i + 1]!];
	const long = b - a;
	const u = Math.min(Math.max((t - a) / long, 0), 1);
	const [p0, p1, p2, p3] = [
		rows[Math.max(i - 1, 0)]!,
		rows[i]!,
		rows[i + 1]!,
		rows[Math.min(i + 2, rows.length - 1)]!
	];
	const [w0, w1] = [
		i ? long / (b - at[i - 1]!) : 0,
		i + 2 < at.length ? long / (at[i + 2]! - a) : 0
	];
	const [u2, u3] = [u * u, u * u * u];
	for (let k = 0; k < NUMBERS; k++) {
		const [m0, m1] = [(p2[k]! - p0[k]!) * w0, (p3[k]! - p1[k]!) * w1];
		out[k] =
			(2 * u3 - 3 * u2 + 1) * p1[k]! +
			(u3 - 2 * u2 + u) * m0 +
			(3 * u2 - 2 * u3) * p2[k]! +
			(u3 - u2) * m1;
	}
}

function running(phase: number, long: number, fast: boolean): Moment {
	const a = phase * Math.PI * 2;
	const [c, s] = [Math.cos(a), Math.sin(a)];
	const foot = (p: number, x: number): V3 => {
		if (!fast) {
			const { y, z } = footAt(p, long);
			return [x, y, z];
		}
		// A runner's foot is down for a third of the stride and lifts high behind.
		const u = ((p % 1) + 1) % 1;
		if (u < 0.34) return [x, 0.095 + 0.09 * Math.max(u - 0.2, 0) * 7, -0.36 + (u / 0.34) * 0.8];
		const v = (u - 0.34) / 0.66;
		const down = 0.183 - 0.088 * v * v * (3 - 2 * v);
		return [
			x,
			down + 0.42 * Math.sin(Math.PI * Math.min(v * 1.12, 1)) ** 1.2 * (1 - 0.55 * v),
			0.44 - 0.8 * (v * v * (3 - 2 * v))
		];
	};
	const [swing, bent] = fast ? [0.3, 1.06] : [0.2, 0.86];
	return {
		...STAND,
		hips: [0, (fast ? 0.885 : 0.915) - 0.022 * Math.cos(a * 2), 0],
		...{ lean: fast ? 0.2 : 0.05, twist: 0.16 * c * (fast ? 1.5 : 1) },
		left: [-0.21, bent + (fast ? 0.12 : 0.02) * c, -0.08 + swing * c],
		right: [0.21, bent - (fast ? 0.12 : 0.02) * c, -0.08 - swing * c],
		...(fast ? { barL: [0.2, -0.8, 0.5], barR: [-0.2, -0.8, 0.5] } : {}),
		...{ footL: foot(phase, -0.08), footR: foot(phase + 0.5, 0.08) },
		...{ toes: fast ? -0.25 * Math.abs(s) : -0.1 * Math.abs(s), knees: 0.08 }
	} as Moment;
}

/** Fills the numbers of a movement at a time; for a walk `t` counts strides. */
export function poseAt(clip: ClipName, t: number, out: Float64Array): void {
	const done = ONCE[clip];
	if (done) {
		between(done, t, out);
		return;
	}
	const w = (every: number, shift = 0) => Math.sin((t / every + shift) * Math.PI * 2);
	if (clip === 'walk' || clip === 'run') out.set(flat(running(t, STRIDE[clip], clip === 'run')));
	else if (clip === 'ready') {
		const { hips, left, right } = READY;
		const [s, up] = [w(1.5), 0.012 * w(0.75)];
		const move = (p: V3, x = 0.02 * s): V3 => [p[0] + x, p[1] + up, p[2]];
		const change = { hips: move(hips, 0.035 * s), left: move(left), right: move(right) };
		out.set(flat({ ...READY, ...change, aside: 0.03 * s }));
	} else if (clip === 'sit')
		out.set(flat({ ...SIT, lean: 0.1 + 0.015 * w(4), turn: 0.25 * w(12), tilt: 0.04 * w(6) }));
	else {
		const sway = { hips: [0.022 + 0.012 * w(12), 0.936, 0.004 * w(6)] as V3, aside: 0.015 * w(12) };
		const base = { ...STAND, ...sway, lean: 0.02 + 0.008 * w(4), turn: 0.2 * w(12, 0.2) };
		if (clip === 'think')
			out.set(
				flat({
					...{ ...base, lean: 0.1, turn: 0.08 * w(6), tilt: -0.3 },
					...{ right: [0.05, 1.44, -0.2 + 0.006 * w(6)], barR: [0.1, -0.5, -0.86], elbows: 0.15 },
					...{ left: [0.1, 1.13, -0.26], barL: [0.2, -0.95, 0.1] }
				})
			);
		else if (clip === 'talk') {
			const beat = Math.max(w(2.4), 0) * (0.6 + 0.4 * w(0.8));
			out.set(
				flat({
					...{ ...base, tilt: 0.05 * w(1.2) },
					...{
						right: [0.26 + 0.06 * beat, 1.05 + 0.16 * beat, -0.32],
						barR: [-0.4, -0.8 + 0.5 * beat, 0.3]
					},
					...{ left: [-0.2, 1.02 + 0.05 * w(1.5), -0.28], barL: [0.5, -0.8, 0.3] }
				})
			);
		} else out.set(flat(base));
	}
}

/** Rows of the table in a second, or in a stride; and seconds until those who wait begin again. */
const [RATE, LOOP] = [40, 12];
const strides = (clip: ClipName) => clip === 'walk' || clip === 'run';

/** All movements as one table: a row of NUMBERS for each fortieth of a second. */
export function reelOf(): Reel {
	const clips: Reel['clips'] = [];
	const rows: number[] = [];
	const now = new Float64Array(NUMBERS);
	for (const [i, clip] of CLIPS.entries()) {
		const long = i >= ROUND ? longOf(clip) : strides(clip) ? 1 : LOOP;
		const count = Math.ceil(long * RATE);
		clips.push({ first: rows.length / NUMBERS, count, long, round: i < ROUND });
		// One row more than there are steps, so that the reader never looks past the end.
		for (let k = 0; k <= count; k++) {
			poseAt(clip, (k / count) * long, now);
			rows.push(...now);
		}
	}
	return { clips, rows: Float32Array.from(rows) };
}
