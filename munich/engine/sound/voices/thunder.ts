// Thunder. A stroke is kilometres long and all of it bangs at once, but its far end is heard many
// seconds after its near one: so it rolls, and the farther off it is the duller and longer.
import type { Dice, Tools } from '../tools';
import type { Voice } from './case';

/** How a stroke's many bends are heard one after another; the ears ask the same, see sources.ts. */
export function claps(k: Dice) {
	const { chance } = k;
	const CLAPS = 11;
	/** How high its low and its high part stand, `age` seconds after the first of it, `far` km off. */
	const clapsAt = (id: number, far: number, age: number): readonly [number, number] => {
		let [low, high] = [0, 0];
		for (let i = 0; i < CLAPS; i++) {
			const start = i ? (1.5 + 1.6 * far) * chance(id * 17 + i, 241) ** 1.4 : 0;
			const since = age - start;
			if (since < 0) continue;
			const rise = 0.008 + 0.05 * far * (0.3 + chance(id * 17 + i, 242));
			const long = 0.25 + (0.35 + 0.3 * far) * chance(id * 17 + i, 243);
			// The nearest bend of the channel strikes first and hardest; the nearer, the more so.
			const first = i ? 0 : 0.9 / far;
			const h = (0.3 + 0.8 * chance(id * 17 + i, 244) + first) * Math.exp(-start / (0.9 + far));
			const up = h * (1 - Math.exp(-since / rise));
			low += up * Math.exp(-since / long);
			high += up * (1 + 2 * first) * Math.exp(-since / (long * 0.25));
		}
		return [low, high / far];
	};
	return { clapsAt };
}

export function thunder(k: Tools & ReturnType<typeof claps>) {
	const { clear, ink, filter, wander, white, rate, clapsAt } = k;
	/** `p`: seconds since the first of it reached us, kilometres to it; `id` is the stroke. */
	const roll = (id: number): Voice => {
		const [deep, boom, crack] = [filter(48, 0.7), filter(110, 0.5), filter(900, 0.4)];
		return {
			play(pen, at, n, p) {
				const age = p[0]!;
				const far = Math.max(p[1]!, 0.3);
				if (age < 0 || age > 24) return;
				const [low, high] = clapsAt(id, far, age);
				boom.tune(70 + 130 / far, 0.5);
				crack.tune(350 + 1500 / far, 0.4);
				const t = at / rate;
				const rough = 0.75 + 0.45 * wander(t * 11, id) + 0.3 * wander(t * 27, id + 1);
				const { wave } = k.sheet;
				clear();
				k.sheet.long = n;
				for (let i = 0; i < n; i++) {
					const x = white(at + i, 360);
					const deeper = 9 * deep.run(x).band + 6 * boom.run(x).band;
					wave[i] = rough * (low * deeper + 1.6 * high * crack.run(x).band);
				}
				ink(pen, at);
			}
		};
	};
	return { thunder: roll };
}
