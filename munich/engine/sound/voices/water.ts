// Water. What one hears of it is mostly air: every bubble that is caught rings as high as it is
// small, a few of them are a drip, a thousand a second are a weir. Under a jetty the waves press
// air into corners and let it go again, which is the soft knock between the splashes.
import type { Pen, Tools } from '../tools';
import type { Voice } from './case';

/** The one thing all water shares. */
export function bubbles(k: Tools) {
	const { ping } = k;
	/** A bubble of a radius in millimetres, some seconds into the sheet. */
	const bubble = (mm: number, height: number, from: number, rise = 0.2) => {
		const hz = 3260 / mm;
		ping(hz, Math.min(10 / hz, 0.045), height, from, rise);
	};
	return { bubble };
}

/** Water that falls and never stops. */
export function weirs(k: Tools & ReturnType<typeof bubbles>) {
	const { chance, white, wander, filter, due, clear, ink, rate, bubble } = k;
	/** `p[0]`: 1 is as wide as the standing wave of the Eisbach. Water that falls and never stops. */
	const fall = (id: number): Voice => {
		const bands = [
			{ f: filter(150, 0.5), h: 1.5, slow: 0.7 },
			{ f: filter(430, 0.5), h: 1.35, slow: 1.3 },
			{ f: filter(1150, 0.5), h: 1.05, slow: 2.3 },
			{ f: filter(2900, 0.45), h: 0.8, slow: 3.7 },
			{ f: filter(6600, 0.6), h: 0.42, slow: 5.1 }
		];
		return {
			play(pen, at, n, p) {
				const { wave } = k.sheet;
				const t = at / rate;
				const size = p[0]!;
				clear();
				k.sheet.long = n;
				// All of it surges, now and then hard, as the hump of water leans and stands up again.
				const lean = wander(t * 0.42, id + 20) + 0.6 * wander(t * 1.15, id + 21);
				const surge = 10 ** (0.16 * lean);
				bands.forEach(({ f, h, slow }, b) => {
					// The wave breathes: each pitch swells for itself, the low ones slowly.
					const swell =
						1 + 0.17 * wander(t * slow, id + b * 3) + 0.1 * wander(t * slow * 3.3, id + b * 3 + 1);
					const g = h * swell * surge * 0.9;
					for (let i = 0; i < n; i++) wave[i]! += g * f.run(white(at + i, 330 + b)).band;
				});
				ink(pen, at, size);
				due(at, n, 1 / 260, 7, id + 41, (i, moment) => {
					clear();
					const mm = 1.2 + 9 * chance(i, 131) ** 2.2;
					bubble(mm, (0.3 + 0.05 * mm) * (0.4 + chance(i, 132)), 0, 0.25);
					ink(pen, moment, 0.75 * size * surge);
				});
			}
		};
	};
	/** `p[0]`: how much falls. Drops and threads of water on a basin. */
	const fountain = (id: number): Voice => {
		const [thin, low] = [filter(3900, 0.4), filter(780, 0.6)];
		return {
			play(pen, at, n, p) {
				const { wave } = k.sheet;
				const t = at / rate;
				clear();
				k.sheet.long = n;
				const swell = 1 + 0.2 * wander(t * 1.6, id) + 0.13 * wander(t * 6.1, id + 1);
				for (let i = 0; i < n; i++) {
					const x = white(at + i, 340 + (id % 31));
					wave[i] = swell * (1.3 * thin.run(x).band + 0.6 * low.run(x).band);
				}
				ink(pen, at, p[0]!);
				due(at, n, 1 / 420, 6, id + 43, (i, moment) => {
					clear();
					bubble(0.8 + 4.5 * chance(i, 133) ** 1.8, 0.5 + chance(i, 134), 0, 0.3);
					ink(pen, moment, 1.1 * p[0]!);
				});
			}
		};
	};
	return { lasting: { fall, fountain } };
}

/** Small waves and single drips. */
export function shores(k: Tools & ReturnType<typeof bubbles>) {
	const { chance, due, clear, ping, puff, ink, bubble } = k;
	/** Small waves against a jetty, a wall or a hull. `p`: strength, then 0 wood, 1 stone, 2 hull. */
	const lap = (pen: Pen, at: number, n: number, p: Float32Array, id: number, height: number) => {
		const strong = p[0]!;
		for (const [every, share] of [
			[1.37, 1],
			[0.83, 0.5],
			[2.9, 1.5]
		] as const)
			due(at, n, every, 0.85, id * 7 + Math.floor(every * 10), (i, moment) => {
				const seed = i * 17 + id;
				const h = share * (0.3 + chance(seed, 135)) * strong;
				if (h < 0.16) return;
				clear();
				const slow = 0.035 + 0.06 * chance(seed, 136);
				puff([260, 1500 + 1500 * strong], slow, 0.06, 0.1 * h, seed);
				puff([1500, 6000], slow * 1.6, 0.05, 0.03 * h, seed + 1);
				if (p[1]! !== 1 && chance(seed, 137) < 0.65) {
					// Air caught under the planks: one or two slow, hollow knocks.
					const hz = 140 + 170 * chance(seed, 138);
					ping(hz, 0.035, 0.42 * h, slow, 0.45);
					if (chance(seed, 139) < 0.4) ping(hz * 1.3, 0.025, 0.25 * h, slow + 0.09, 0.5);
				}
				for (let b = 0; b < 9; b++) {
					const when = slow + 0.55 * chance(seed + b, 140) ** 1.5;
					bubble(1.3 + 4 * chance(seed + b, 141), 0.16 * h * chance(seed + b, 142), when, 0.35);
				}
				ink(pen, moment, height);
			});
	};
	/** `p`: seconds between two drips, then 0 stone, 1 a puddle, 2 metal. */
	const drip = (pen: Pen, at: number, n: number, p: Float32Array, id: number, height: number) =>
		due(at, n, Math.max(p[0]!, 0.05), 0.16, id, (i, moment) => {
			clear();
			const h = 0.55 + 0.6 * chance(i, 150);
			if (p[1]! === 1) {
				ping(4300, 0.0005, 0.25 * h);
				bubble(
					1.5 + 1.6 * chance(id, 151) + 0.25 * chance(i, 152),
					h,
					0.011 + 0.006 * chance(i, 153),
					0.25
				);
			} else if (p[1]! === 2) {
				const base = 700 + 900 * chance(id, 154);
				for (const [part, m] of [
					[1, 1],
					[1.61, 0.7],
					[2.74, 0.5]
				] as const)
					ping(base * part, 0.045 * m, 0.5 * h * m * (0.6 + 0.6 * chance(i, part)));
			} else {
				ping(2900 + 700 * chance(i, 155), 0.0009, h);
				puff([1500, 7000], 0.0006, 0.004, 0.2 * h, i);
			}
			ink(pen, moment, height);
		});
	return { lap, drip };
}

export function water(k: Tools & ReturnType<typeof bubbles> & ReturnType<typeof shores>) {
	const { chance, clear, ping, puff, ink, rate, bubble, lap, drip } = k;
	const catches = (seed: number) => {
		puff([220, 2400], 0.018, 0.05, 0.16, seed);
		ping(190 + 90 * chance(seed, 143), 0.04, 0.4, 0.03, 0.8);
		for (let b = 0; b < 8; b++)
			bubble(
				2 + 7 * chance(seed + b, 144),
				0.2 * chance(seed + b, 145),
				0.04 + 0.3 * chance(seed + b, 146)
			);
		// The blade pulls a whirl of air behind it.
		puff([180, 900], 0.2, 0.22, 0.07, seed + 1, 0.05);
	};
	const leaves = (seed: number) => {
		puff([500, 4200], 0.02, 0.06, 0.09, seed);
		for (let d = 0; d < 13; d++) {
			// What runs off the blade falls fast at first and then ever more slowly.
			const when = 0.06 + 1.25 * ((d + chance(seed + d, 147)) / 13) ** 1.7;
			bubble(
				1.1 + 2.4 * chance(seed + d, 148),
				0.3 * (0.3 + chance(seed + d, 149)) * (1 - d / 18),
				when,
				0.3
			);
			ping(4600, 0.0005, 0.08, when - 0.006);
		}
	};
	const rowlock = (seed: number, h: number) => {
		for (const [hz, fade, g] of [
			[210, 0.03, 0.5],
			[455, 0.02, 0.5],
			[890, 0.011, 0.35],
			[2300, 0.004, 0.2]
		] as const)
			ping(hz * (0.92 + 0.16 * chance(seed, hz)), fade, g * h);
	};
	/** Two oars. `p`: strokes a second, and the stroke they were in when we were told. */
	const row = (
		pen: Pen,
		[at, n, since]: readonly [number, number, number],
		p: Float32Array,
		id: number,
		height: number
	) => {
		const from = p[1]! + p[0]! * since;
		const to = from + (p[0]! * n) / rate;
		const parts = [
			[0, catches],
			[0.41, leaves],
			[0.03, (s: number) => rowlock(s, 0.6)],
			[0.44, (s: number) => rowlock(s, 0.4)]
		] as const;
		for (const [part, [offset, draw]] of parts.entries())
			for (const oar of [0, 1]) {
				const mine = offset + 0.009 * oar;
				for (let j = Math.ceil(from - mine); j + mine < to; j++) {
					clear();
					draw(j * 40 + part * 9 + oar * 3 + id);
					ink(
						pen,
						at + Math.floor(((j + mine - from) / (to - from)) * n),
						height * (0.75 + 0.4 * chance(j, oar))
					);
				}
			}
	};
	return { water: { row, lap, drip } };
}
export type WaterSounds = ReturnType<typeof water>;
