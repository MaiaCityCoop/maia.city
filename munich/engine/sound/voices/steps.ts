// A step is two blows, the heel and a tenth of a second later the sole, and what the ground does
// in between. Loose ground is not one sound but the many small ones of its grains.
import type { Rows, Shoe, Under } from '../rows';
import type { Pen, Tools } from '../tools';

/** The shoe on firm ground. */
export function soles(k: Tools) {
	const { chance, ping, puff } = k;
	const firm = (
		shoe: Rows['shoe'][Shoe],
		who: number,
		seed: number,
		lands: number,
		hollow: boolean
	) => {
		const { hard, weight } = shoe;
		// A shoe keeps its voice from step to step; if it changed, steps in a church would play a tune.
		const tune = shoe.pitch * (0.9 + 0.2 * chance(who, 65)) * (0.985 + 0.03 * chance(seed, 65));
		// What changes is where the foot meets the ground, so every part of the blow has its own height.
		const h = (part: number) => 0.3 + 1.4 * chance(seed, 700 + part);
		const sole = lands + 0.015 * (chance(seed, 720) - 0.5) * 2;
		// The harder the heel, the more it is a click without a note: the room rings, not the shoe.
		ping(1850 * tune, 0.0018 / (1 + 2.5 * hard), 0.65 * hard * h(1));
		ping(3150 * tune, 0.0005, 0.5 * hard * h(2));
		ping(5300 * tune, 0.0005, 0.4 * hard * h(3));
		puff([1400, 9000], 0.0003, 0.0016 + 0.0012 * chance(seed, 721), 0.5 * hard * h(4), seed);
		// Stone hardly moves, so little of the weight is heard; most lies in the shoe itself.
		ping(96 + 14 * chance(seed, 66), 0.012, 0.13 * weight * h(5));
		ping(215 * (0.9 + 0.2 * chance(seed, 67)), 0.008, 0.17 * weight * h(6));
		ping(520 * tune, 0.004, 0.2 * weight * h(7));
		ping(980 * tune, 0.0032, 0.22 * weight * (0.4 + 0.6 * Math.min(hard, 1)) * h(8));
		// A soft sole is laid down rather than set: a press of air and grit, never the same twice.
		const soft = Math.max(1 - hard, 0);
		puff([300, 2600], 0.0015, 0.007 + 0.006 * chance(seed, 722), 0.16 * soft * h(9), seed + 3);
		puff([500, 4200], 0.002, 0.014, (0.2 + 0.1 * soft) * shoe.sole * h(10), seed + 1, sole);
		ping(640 * tune, 0.0038, 0.2 * shoe.sole * h(11), sole);
		ping(1320 * tune, 0.0022, 0.14 * shoe.sole * h(12), sole);
		ping(150, 0.01, 0.1 * weight * h(13), sole);
		// The tip leaves the ground with a faint scrape, not every time.
		if (chance(seed, 68) < 0.5)
			puff([1600, 6500], 0.02, 0.03, 0.022 * shoe.sole, seed + 2, sole + 0.42);
		if (!hollow) return;
		// Boards of one jetty are cut alike: each has its own voice, but no two are notes apart.
		const plank = 0.95 + 0.1 * chance(seed, 69);
		[112, 236, 402, 655].forEach((hz, n) =>
			ping(hz * plank, 0.05 / (1 + n), (0.4 * h(14 + n)) / (1 + 0.6 * n))
		);
	};
	return { firm };
}

/** Gravel, snow and grass: not one sound but the many small ones of their grains. */
export function crumbs(k: Tools) {
	const { chance, ping, puff } = k;
	/** Many small blows between two moments, few of them loud; `band` holds their pitches. */
	const grains = (
		seed: number,
		count: number,
		[from, to]: readonly [number, number],
		band: readonly [number, number],
		fade: number,
		height: number
	) => {
		for (let g = 0; g < count; g++) {
			const n = seed + g * 7919;
			const when = from + (to - from) * chance(n, 61);
			const hz = band[0] * (band[1] / band[0]) ** chance(n, 62);
			const h = height * 0.22 * Math.min((1 - 0.98 * chance(n, 63)) ** -0.55, 5);
			ping(hz, fade * (0.5 + chance(n, 64)), h, when);
		}
	};
	const loose = {
		gravel(seed: number, weight: number, sole: number) {
			puff([260, 1500], 0.01, 0.035, 0.2 * weight, seed);
			ping(84, 0.016, 0.3 * weight);
			grains(seed, 26, [0, 0.13], [1100, 5800], 0.0011, 0.55);
			grains(seed + 1, 20, [sole + 0.02, sole + 0.24], [1300, 6500], 0.0009, 0.3);
			grains(seed + 2, 12, [sole + 0.34, sole + 0.5], [1500, 6500], 0.0009, 0.24);
		},
		snow(seed: number, weight: number, sole: number) {
			puff([180, 1300], 0.03, 0.05, 0.3 * weight, seed);
			grains(seed, 60, [0, 0.2], [420, 2400], 0.0022, 0.2);
			grains(seed + 1, 34, [sole + 0.05, sole + 0.32], [480, 2600], 0.002, 0.14);
			// Crystals that are pressed together stick and slip: the creak of cold snow.
			const pitch = 620 + 420 * chance(seed, 71);
			for (let i = 0, when = 0.03; when < 0.17; i++) {
				ping(pitch * (1 + when), 0.0026, 0.09 * chance(seed + i, 72), when);
				when += 0.0075 + 0.005 * chance(seed + i, 73);
			}
		},
		grass(seed: number, weight: number, sole: number) {
			puff([400, 2600], 0.014, 0.04, 0.09, seed);
			puff([900, 4500], 0.03, 0.05, 0.035, seed + 1, sole + 0.2);
			ping(78, 0.014, 0.28 * weight);
		}
	};
	return { loose };
}

export function steps(
	k: Tools &
		ReturnType<typeof soles> &
		ReturnType<typeof crumbs> & { rows: Rows; grounds: readonly Under[] }
) {
	const { chance, clear, ping, puff, ink, rows, firm, loose } = k;
	const shoes = Object.values(rows.shoe);
	const soaked = (seed: number, wet: number, sole: number) => {
		puff([1300, 8500], 0.004, 0.02, 0.09 * wet, seed + 5);
		puff([1000, 7000], 0.007, 0.028, 0.085 * wet, seed + 6, sole);
		for (let b = 0; b < 4; b++) {
			const n = seed + b * 31;
			if (chance(n, 74) > wet * 0.7) continue;
			const hz = 900 + 1900 * chance(n, 75);
			ping(hz, 9 / hz, 0.1, sole + 0.03 + 0.16 * chance(n, 76), 0.3);
		}
	};
	/** One foot comes down. `who` keeps their gait, `count` makes each step a new one. */
	const step = (
		pen: Pen,
		moment: number,
		[who, count, pace]: readonly [number, number, number],
		[ground, shoe, wet]: readonly [Under, number, number],
		height: number
	) => {
		const seed = Math.floor(who * 1009 + count * 13);
		const row = shoes[shoe] ?? shoes[0]!;
		const sole = (0.115 - 0.02 * chance(who, 77)) * Math.min(1.35 / Math.max(pace, 0.6), 1.5);
		clear();
		if (ground === 'gravel' || ground === 'snow' || ground === 'grass')
			loose[ground](seed, row.weight, sole);
		else firm(row, who, seed, sole, ground === 'wood');
		if (wet > 0.05 && ground !== 'snow') soaked(seed, wet, sole);
		// Nobody limps, but no two feet are alike either.
		const foot = count & 1 ? 1 + 0.16 * (chance(who, 78) - 0.5) : 1;
		const uneven = 0.76 + 0.48 * chance(seed, 79);
		const late = Math.floor(0.018 * k.rate * chance(seed, 80));
		ink(pen, moment + late, height * foot * uneven * (0.55 + 0.33 * pace));
	};
	const last = new Map<number, number>();
	/**
	 * Every foot somebody puts down in these samples. `p` is strides a second, the stride they were
	 * in when we were told, `since` seconds ago, ground and shoe as one number, and how wet it is.
	 */
	const walk = (
		pen: Pen,
		[at, n, since]: readonly [number, number, number],
		p: Float32Array,
		who: number,
		height: number
	) => {
		const told = 2 * (p[1]! + p[0]! * since);
		const to = told + (2 * p[0]! * n) / k.rate;
		const before = last.get(who);
		// A word that came a moment late must neither lose a step nor make one twice.
		const from = before !== undefined && Math.abs(before - told) < 0.4 ? before : told;
		if (last.size > 300) last.clear();
		last.set(who, to);
		for (let j = Math.ceil(from); j < to; j++) {
			const moment = at + Math.floor((Math.max(j - told, 0) / Math.max(to - told, 1e-9)) * n);
			const ground = k.grounds[p[2]! >> 3] ?? 'stone';
			step(pen, moment, [who, j, p[0]! * 1.42], [ground, p[2]! & 7, p[3]!], height);
		}
	};
	return { steps: { walk } };
}
export type Steps = ReturnType<typeof steps>;
