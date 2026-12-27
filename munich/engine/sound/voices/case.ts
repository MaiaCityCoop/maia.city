// A trolley case. Two small hard wheels fall into every joint of the paving they cross, so the
// rhythm is the ground's and the walker's, never a clock's; the empty shell above rings along.
import type { Rows, Under } from '../rows';
import type { Pen, Tools } from '../tools';

export type Voice = {
	/**
	 * Writes `n` samples from `at` on. `p` holds a, b, c, d, e now and then again at the end, and
	 * after them f, now and at the end.
	 */
	play(pen: Pen, at: number, n: number, p: Float64Array): void;
};

/** A wheel falls into a joint: the wheel clicks, the shell answers, the handle rattles. */
export function shells(k: Tools) {
	const { chance, clear, ping, puff, ink } = k;
	/** The shell's own tones and how long each lasts. */
	const SHELL = [
		[127, 0.03, 0.3],
		[191, 0.03, 0.6],
		[283, 0.028, 0.9],
		[418, 0.022, 1],
		[590, 0.012, 0.95],
		[845, 0.008, 0.8],
		[1190, 0.005, 0.7],
		[1640, 0.003, 0.6]
	] as const;
	const joint = (pen: Pen, moment: number, seed: number, hard: number, wet: number) => {
		clear();
		// Each blow lands elsewhere on the wheel, so the shell never answers with the same chord.
		for (const [i, [hz, fade, h]] of SHELL.entries())
			ping(hz * (0.89 + 0.22 * chance(seed, i)), fade, 0.42 * h * chance(seed, 10 + i));
		puff([240, 2100], 0.0007, 0.011, 0.24, seed + 9);
		const click = 1900 + 1700 * chance(seed, 17);
		ping(click, 0.0015, 0.75 * (1 - 0.25 * wet));
		ping(click * 1.71, 0.001, 0.6 * (1 - 0.25 * wet));
		puff([900, 7000], 0.0004, 0.003, 0.2, seed);
		// The pulled-out handle has play in its tubes and answers a moment later.
		if (chance(seed, 18) < 0.55) {
			const late = 0.005 + 0.016 * chance(seed, 19);
			ping(2650 + 500 * chance(seed, 20), 0.005, 0.13, late);
			ping(4350 + 700 * chance(seed, 21), 0.0035, 0.09, late);
		}
		ink(pen, moment, hard * 1.6);
	};
	return { joint };
}

export function cases(
	k: Tools & ReturnType<typeof shells> & { rows: Rows; grounds: readonly Under[] }
) {
	const { chance, white, wander, filter, clear, ink, rate, rows, grounds, joint } = k;
	const newCase = (id: number): Voice => {
		const [low, mid, top, spray] = [
			filter(240, 2),
			filter(560, 1.4),
			filter(1700, 0.8),
			filter(2900, 0.5)
		];
		/** The hand pulls with every step, so the case never runs quite evenly. */
		const pulled = (run: number) => run + 0.008 * Math.sin((run * 6.2832) / 0.71);
		return {
			play(pen, at, n, p) {
				const ground = rows.ground[grounds[p[2]!] ?? 'stone'];
				const wet = p[3]!;
				const [from, run] = [pulled(p[1]!), pulled(p[6]!)];
				const speed = ((run - from) * rate) / n;
				if (speed < 0.05 || speed > 12) return;
				const hard = (speed / 1.3) ** 1.25;
				const { joint: every, uneven, deep, grain } = ground;
				for (let wheel = 0; wheel < 2; wheel++) {
					const last = Math.floor(run / every) + 1;
					for (let j = Math.floor(from / every) - 1; j <= last; j++) {
						const seed = j * 2 + wheel + id * 77;
						const slant = 0.022 * (wheel - 0.5) * (0.4 + chance(j, 23));
						const s = (j + uneven * (chance(j, 24) - 0.5)) * every + slant;
						if (s < from || s >= run) continue;
						const moment = at + Math.floor(((s - from) / (run - from)) * n);
						const blow = deep * (0.25 + 0.95 * chance(seed, 25) ** 1.6);
						joint(pen, moment, seed, hard * blow, wet);
					}
				}
				rolling(pen, at, n, [from, run], hard * grain, wet);
			}
		};
		function rolling(pen: Pen, at: number, n: number, way: number[], h: number, wet: number) {
			const wave = k.sheet.wave;
			clear();
			k.sheet.long = n;
			const step = (way[1]! - way[0]!) / n;
			for (let i = 0; i < n; i++) {
				const s = way[0]! + step * i;
				// The grain of the stone lies in the ground: twice as fast is an octave higher.
				const x = wander(s / 0.0031, 3) + 0.8 * wander(s / 0.0011, 4) + 0.5 * wander(s / 0.0005, 5);
				const hiss = spray.run(white(at + i, 6)).band * (0.5 + 1.3 * Math.abs(x) + 0.5 * wet);
				wave[i] =
					low.run(x).band * 0.4 + mid.run(x).band * 0.7 + top.run(x).band * 1.1 + hiss * 0.55;
			}
			ink(pen, at, h * 0.42);
		}
	};
	return { newCase };
}
export type Cases = ReturnType<typeof cases>;
