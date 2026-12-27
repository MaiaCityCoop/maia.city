// Birds, and a dog far away. All of them are throats, so all are drawn alike: a pitch that moves, a
// row of overtones shaped by a beak or a muzzle, a height that swells and falls, some roughness.
import type { Pen, Tools } from '../tools';

/** One call of a throat, whatever sits on it. */
export function beaks(k: Tools) {
	const { white, wander, sheet, rate } = k;
	type Call = {
		lasts: number;
		/** Hertz and height at each share of the call, both from 0 to 1. */
		pitch(u: number): number;
		height(u: number): number;
		/** Where the beak or the muzzle lets most through, how wide in octaves, and how many tones. */
		beak: readonly [number, number];
		tones: number;
		rough: number;
	};
	const call = (
		{ lasts, pitch, height, beak, tones, rough }: Call,
		from: number,
		h: number,
		seed: number
	) => {
		const [first, n] = [Math.floor(from * rate), Math.floor(lasts * rate)];
		const last = Math.min(first + n, sheet.wave.length);
		sheet.long = Math.max(sheet.long, last);
		let turn = 0;
		const parts = new Float64Array(tones);
		for (let i = first; i < last; i++) {
			const u = (i - first) / n;
			const x = white(i, seed);
			const hz = pitch(u) * (1 + 0.02 * rough * wander(i / (rate * 0.004), seed));
			turn += (hz * (1 + 0.05 * rough * x)) / rate;
			if ((i - first) % 32 === 0)
				for (let m = 0; m < tones; m++) {
					const f = hz * (m + 1);
					const away = Math.log2(f / beak[0]) / beak[1];
					parts[m] = f < rate * 0.42 ? Math.exp(-away * away) + 0.03 / (m + 1) : 0;
				}
			let y = 0;
			for (let m = 0; m < tones; m++) y += parts[m]! * Math.sin(6.2832 * turn * (m + 1) + m * 1.3);
			sheet.wave[i]! += h * height(u) * y * (1 + 0.7 * rough * x);
		}
	};
	const swell = (rise: number, fall: number) => (u: number) =>
		Math.min(u / rise, 1, (1 - u) / fall) ** 1.5;
	return { call, swell };
}

export function smallBirds(k: Tools & ReturnType<typeof beaks>) {
	const { chance, puff, call, swell } = k;
	const small = {
		/** A sparrow says one thing, and never twice in the same way. */
		sparrow(seed: number, who: number) {
			const high = 3300 + 900 * chance(who, 171);
			const kind = chance(seed, 172);
			const lift = kind < 0.5 ? 1300 : -900;
			const notes = kind > 0.8 ? 2 : 1;
			for (let i = 0; i < notes; i++)
				call(
					{
						lasts: 0.055 + 0.06 * chance(seed + i, 173),
						pitch: (u) => high + lift * Math.sin(Math.PI * u) - 700 * u + 200 * chance(seed, 174),
						height: swell(0.12, 0.5),
						beak: [4200, 0.8],
						tones: 2,
						rough: 0.25
					},
					i * 0.1,
					0.6,
					seed
				);
		},
		/** Swifts scream while they race round the houses: a buzz that hangs on one high tone. */
		swift(seed: number) {
			const high = 4900 + 900 * chance(seed, 175);
			const buzz = 62 + 25 * chance(seed, 176);
			const lasts = 0.6 + 0.7 * chance(seed, 177);
			call(
				{
					lasts,
					pitch: (u) =>
						high *
						(1 + 0.07 * Math.sin(Math.PI * u) - 0.05 * u) *
						(1 + 0.035 * Math.sin(6.2832 * buzz * lasts * u)),
					height: (u) =>
						swell(0.15, 0.3)(u) * (0.6 + 0.4 * Math.sin(6.2832 * buzz * lasts * u + 1)),
					beak: [5600, 0.7],
					tones: 2,
					rough: 0.5
				},
				0,
				0.55,
				seed
			);
		},
		/** Wings that clap over the back as the bird goes up, ever faster and farther. */
		pigeon(seed: number) {
			for (let i = 0, when = 0; i < 11 && when < 1.4; i++) {
				const h = 0.55 * 0.86 ** i * (0.6 + 0.6 * chance(seed + i, 187));
				if (i < 6) puff([500, 5200], 0.0012, 0.008, h, seed + i, when);
				puff([350, 2600], 0.014, 0.022, h * 0.6, seed + i + 50, when + 0.012);
				puff([2600, 6000], 0.018, 0.02, h * 0.1, seed + i + 70, when + 0.02);
				when += 0.115 - 0.003 * i + 0.012 * chance(seed + i, 188);
			}
		}
	};
	return { small };
}

/** A song and not a single call. */
export function singers(k: Tools & ReturnType<typeof beaks>) {
	const { chance, call, swell } = k;
	const song = {
		/** A blackbird on a ridge: a few slow fluted notes, each a glide, and a quick twitter after. */
		blackbird(seed: number) {
			const notes = 3 + Math.floor(chance(seed, 161) * 3.4);
			let when = 0;
			for (let i = 0; i < notes; i++) {
				const [from, to] = [chance(seed + i, 162), chance(seed + i, 163)];
				const lasts = 0.13 + 0.2 * chance(seed + i, 164);
				const [a, b] = [1750 + 950 * from, 1750 + 950 * to];
				call(
					{
						lasts,
						pitch: (u) => (a + (b - a) * u) * (1 + 0.012 * Math.sin(6.2832 * 26 * lasts * u)),
						height: swell(0.18, 0.3),
						beak: [2300, 1],
						tones: 2,
						rough: 0.06
					},
					when,
					0.5 * (0.7 + 0.3 * chance(seed + i, 165)),
					seed + i
				);
				when += lasts + 0.03 + 0.07 * chance(seed + i, 166);
			}
			if (chance(seed, 167) < 0.3) return;
			for (let i = 0; i < 5; i++, when += 0.045) {
				const high = 5200 + 1900 * chance(seed + i, 168);
				const pitch = (u: number) => high * (1 + 0.16 * Math.sin(Math.PI * u));
				const how = { height: swell(0.2, 0.4), beak: [5800, 0.8] as const, tones: 1, rough: 0.2 };
				call({ lasts: 0.04, pitch, ...how }, when, 0.16, seed + i);
			}
		}
	};
	return { song };
}

export function largeThroats(k: Tools & ReturnType<typeof beaks>) {
	const { chance, call, swell } = k;
	const large = {
		goose(seed: number, who: number) {
			const deep = 290 + 90 * chance(who, 178);
			const times = 1 + Math.floor(chance(seed, 179) * 3.4);
			for (let i = 0, when = 0; i < times; i++) {
				const lasts = 0.17 + 0.12 * chance(seed + i, 180);
				// The voice breaks upwards in the first third of the honk.
				const leap = 1.55 + 0.25 * chance(seed + i, 181);
				call(
					{
						lasts,
						pitch: (u) => deep * (u < 0.24 ? 1 + 0.4 * u : leap - 0.25 * u),
						height: swell(0.1, 0.35),
						beak: [1350, 0.95],
						tones: 13,
						rough: 0.55
					},
					when,
					0.26 * (0.7 + 0.5 * chance(seed + i, 182)),
					seed + i
				);
				when += lasts + 0.05 + 0.13 * chance(seed + i, 183);
			}
		},
		duck(seed: number, who: number) {
			const deep = 215 + 50 * chance(who, 184);
			const times = 2 + Math.floor(chance(seed, 185) * 5);
			for (let i = 0; i < times; i++)
				call(
					{
						lasts: 0.15 - 0.012 * i,
						pitch: (u) => deep * (1.12 - 0.3 * u) * (1 - 0.02 * i),
						height: swell(0.1, 0.45),
						beak: [2100, 0.75],
						tones: 18,
						rough: 0.95
					},
					i * (0.205 + 0.03 * chance(seed, 186)),
					0.3 * 0.82 ** i,
					seed + i
				);
		},
		dog(seed: number, who: number) {
			const deep = 330 + 260 * chance(who, 189);
			const times = 1 + Math.floor(chance(seed, 190) * 3.6);
			for (let i = 0, when = 0; i < times && when < 1.35; i++) {
				call(
					{
						lasts: 0.13 + 0.05 * chance(seed + i, 191),
						pitch: (u) => deep * (0.8 + 0.65 * Math.sin(Math.PI * Math.min(u * 1.25, 1)) ** 0.7),
						height: swell(0.06, 0.55),
						beak: [980, 0.95],
						tones: 9,
						rough: 0.8
					},
					when,
					0.36,
					seed + i
				);
				when += 0.3 + 0.24 * chance(seed + i, 192);
			}
		}
	};
	return { large };
}

type Throats = ReturnType<typeof smallBirds> &
	ReturnType<typeof singers> &
	ReturnType<typeof largeThroats>;
export function birds(k: Tools & Throats) {
	const { chance, wander, due, clear, ink, rate, small, song, large } = k;
	const songs = { ...small, ...song, ...large };
	/** Seconds between two calls of one of them, on the average. */
	const EVERY = {
		sparrow: 1.5,
		swift: 3.4,
		goose: 6.5,
		duck: 8,
		pigeon: 17,
		dog: 13,
		blackbird: 5
	} as const;
	type Bird = keyof typeof songs;
	/** `p[0]`: how many there are. Each calls when it likes; the others often answer. */
	const cry = (
		kind: Bird,
		pen: Pen,
		at: number,
		n: number,
		p: Float32Array,
		id: number,
		height: number
	) => {
		const many = Math.max(Math.round(p[0]!), 1);
		for (let who = 0; who < Math.min(many, 6); who++)
			due(at, n, EVERY[kind], 1.4, id * 11 + who, (i, moment) => {
				const seed = i * 53 + who * 7 + id;
				const stirred = 0.55 + 0.45 * wander(moment / rate / 9, id);
				if (chance(seed, 193) > stirred) return;
				clear();
				songs[kind](seed, id * 11 + who);
				ink(pen, moment, height * (0.55 + 0.6 * chance(seed, 194)));
			});
	};
	return { birds: { cry } };
}
export type Birds = ReturnType<typeof birds>;
