// Many voices without a word. Each speaker is a throat that opens a hundred to two hundred times a
// second and a mouth that wanders between vowels, syllable after syllable, with pauses to listen.
// The vowels follow from chance, so nobody says anything, and nobody can be understood.
import type { Tools } from '../tools';
import type { Voice } from './case';

/** One speaker, who says nothing. */
export function throats(k: Tools) {
	const { chance, white, wander, pole, filter, rate } = k;
	/** The first two tones of the mouth for a, e, i, o, u, a short open one, and a German ä. */
	const VOWELS = [
		[720, 1180],
		[420, 1980],
		[300, 2180],
		[440, 830],
		[330, 760],
		[500, 1450],
		[610, 1720]
	] as const;

	const talker = (seed: number) => {
		const high = chance(seed, 161) < 0.5;
		const note = high ? 175 + 60 * chance(seed, 162) : 95 + 45 * chance(seed, 162);
		const pace = 4 + 1.6 * chance(seed, 163);
		const [one, two, three, breath] = [
			filter(500, 5),
			filter(1500, 8),
			filter(2600, 7),
			filter(4300, 0.9)
		];
		const soft = pole(high ? 2600 : 2000);
		let [turn, y, said] = [0, 0, Number.NaN];
		const mouth = high ? 1.13 : 1;
		return (wave: Float32Array, at: number, n: number, lively: number) => {
			const t = at / rate;
			const talks = wander(t / 2.4 + seed, seed + 1) + 0.55 * lively - 0.1;
			if (talks < 0) return;
			const s = t * pace + 0.35 * wander(t * 1.3, seed + 2);
			const i = Math.floor(s);
			const u = s - i;
			// Between two syllables the throat is shut, so each may begin anew: then what one hears hangs
			// on the second alone, and not on when somebody began to listen.
			if (i !== said) turn = chance(i, seed + 10);
			said = i;
			const from = VOWELS[Math.floor(chance(i, seed + 3) * 7)]!;
			const to = VOWELS[Math.floor(chance(i + 1, seed + 3) * 7)]!;
			const glide = Math.min(Math.max((u - 0.55) / 0.45, 0), 1);
			one.tune(mouth * (from[0] + (to[0] - from[0]) * glide), 5);
			two.tune(mouth * (from[1] + (to[1] - from[1]) * glide), 8);
			three.tune(mouth * (2500 + 300 * chance(i, seed + 4)), 7);
			const rest = chance(i, seed + 5) < 0.13;
			const voiced = rest
				? 0
				: Math.sin(Math.PI * Math.min(u * 1.1, 1)) ** 0.6 * (0.55 + 0.6 * chance(i, seed + 6));
			// Between two syllables a consonant hisses, not always.
			const hiss = chance(i, seed + 7) < 0.45 && u > 0.82 ? 0.15 : 0.005;
			const hz =
				note *
				(1 + 0.16 * wander(t * 0.9, seed + 8) + 0.09 * wander(t * 3.7, seed + 9) + 0.05 * lively);
			const loud = Math.min(talks * 4, 1);
			for (let j = 0; j < n; j++) {
				const x = white(at + j, 350 + (seed % 61));
				turn += (hz * (1 + 0.012 * x)) / rate;
				turn -= Math.floor(turn);
				// The throat opens slowly and shuts fast.
				const throat =
					turn < 0.62
						? Math.sin((turn / 0.62) * 1.5708)
						: turn < 0.74
							? 1 - (turn - 0.62) / 0.12
							: 0;
				y += soft * (throat - 0.44 - y);
				const v = (y + 0.02 * x) * voiced;
				wave[j]! +=
					loud *
					(2 * one.run(v).band +
						4.2 * two.run(v).band +
						5 * three.run(v).band +
						hiss * breath.run(x).band);
			}
		};
	};
	return { talker };
}

export function crowd(k: Tools & ReturnType<typeof throats>) {
	const { white, wander, pole, filter, clear, ink, rate, talker, air } = k;
	/** `p`: how many people, how lively from 0 to 1, how much of the room they fill. */
	const murmur = (id: number): Voice => {
		const talkers = Array.from({ length: air.talkers }, (_, i) => talker(id * 37 + i * 5 + 1));
		const [low, high] = [filter(430, 0.5), filter(1500, 0.7)];
		const dull = pole(1100);
		let haze = 0;
		return {
			play(pen, at, n, p) {
				const { wave } = k.sheet;
				const [people, lively] = [Math.max(p[0]!, 1), p[1]!];
				clear();
				k.sheet.long = n;
				const near = Math.min(people, air.talkers, talkers.length);
				for (let i = 0; i < near; i++) talkers[i]!(wave, at, n, lively);
				// Beyond a dozen nobody hears single voices, only their sum, which never stands still.
				const t = at / rate;
				const many = Math.sqrt(Math.max(people - near, 0) / 10);
				const swell = many * (0.75 + 0.2 * wander(t * 4.6, id) + 0.2 * wander(t * 0.7, id + 1));
				for (let i = 0; i < n; i++) {
					haze += dull * (white(at + i, 349) - haze);
					wave[i] = wave[i]! + swell * (1.8 * low.run(haze).band + 0.15 * high.run(haze).band);
				}
				ink(pen, at);
			}
		};
	};
	return { murmur };
}
