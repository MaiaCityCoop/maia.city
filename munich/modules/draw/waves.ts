// The sounds of games, each made out of a few tones and a puff of noise by the worker of the first
// game that starts.
import { type SoundName, SOUNDS } from '../door/contract';

/** Tones as [hertz, how loud, seconds until it is gone], then noise the same way with its middle. */
type Recipe = {
	tones?: [number, number, number][];
	noise?: [number, number, number];
	again?: number[];
};
const RECIPES: Record<SoundName, Recipe> = {
	tick: {
		tones: [
			[2150, 0.5, 0.012],
			[3900, 0.25, 0.007]
		],
		noise: [3500, 0.35, 0.006]
	},
	tock: {
		tones: [
			[1150, 0.55, 0.02],
			[2300, 0.2, 0.01]
		],
		noise: [1800, 0.3, 0.008]
	},
	thud: { tones: [[82, 0.9, 0.09]], noise: [220, 0.4, 0.05] },
	bounce: {
		tones: [
			[128, 0.8, 0.07],
			[310, 0.25, 0.03]
		],
		noise: [700, 0.3, 0.02]
	},
	kick: {
		tones: [
			[96, 0.9, 0.06],
			[240, 0.3, 0.03]
		],
		noise: [1100, 0.55, 0.025]
	},
	wood: {
		tones: [
			[420, 0.6, 0.05],
			[1090, 0.35, 0.03]
		],
		noise: [1500, 0.3, 0.012]
	},
	stone: { tones: [[760, 0.3, 0.02]], noise: [2300, 0.6, 0.02] },
	metal: {
		tones: [
			[523, 0.3, 0.5],
			[1307, 0.3, 0.35],
			[2790, 0.2, 0.2]
		],
		noise: [3000, 0.2, 0.01]
	},
	net: { noise: [2600, 0.35, 0.11] },
	whistle: {
		tones: [
			[2790, 0.4, 0.35],
			[2870, 0.4, 0.35]
		],
		noise: [2800, 0.1, 0.3]
	},
	step: { noise: [900, 0.4, 0.035], tones: [[110, 0.25, 0.03]] },
	cheer: {
		noise: [900, 0.35, 0.9],
		tones: [
			[420, 0.06, 0.8],
			[530, 0.06, 0.7]
		]
	},
	sigh: { noise: [520, 0.3, 0.5] },
	clap: { noise: [1500, 0.6, 0.03], again: [0.19, 0.36, 0.55, 0.71] },
	bell: {
		tones: [
			[880, 0.4, 1.2],
			[1760, 0.25, 0.8],
			[2637, 0.15, 0.5]
		]
	},
	click: { tones: [[2600, 0.4, 0.005]], noise: [4200, 0.4, 0.004] },
	splash: { noise: [1300, 0.5, 0.25] },
	swish: { noise: [1900, 0.22, 0.09] }
};
const LONG = 1.6;

/** One sound as a wave, one metre away. */
export function waveOf(name: SoundName, rate: number): Float32Array<ArrayBuffer> {
	const { tones = [], noise, again = [] } = RECIPES[name];
	const longest = Math.max(...tones.map(([, , t]) => t), noise?.[2] ?? 0) * 5;
	const one = new Float32Array(Math.ceil(Math.min(longest, LONG) * rate));
	let [low, band, seed] = [0, 0, 7];
	for (let i = 0; i < one.length; i++) {
		const t = i / rate;
		// It starts within half a millisecond, or it would click.
		const begin = Math.min(t * 2000, 1);
		for (const [hertz, loud, gone] of tones)
			one[i]! += begin * loud * Math.exp(-t / gone) * Math.sin(6.2832 * hertz * t);
		if (!noise) continue;
		seed = (seed * 16807) % 2147483647;
		const f = 2 * Math.sin((Math.PI * Math.min(noise[0], rate / 7)) / rate);
		low += f * band;
		band += f * (seed / 1073741824 - 1 - low - 0.9 * band);
		one[i]! += begin * noise[1] * Math.exp(-t / noise[2]) * band * 1.6;
	}
	const out = new Float32Array(one.length + Math.ceil((again.at(-1) ?? 0) * rate));
	for (const [i, at] of [0, ...again].entries()) {
		const first = Math.round(at * rate);
		for (let k = 0; k < one.length && first + k < out.length; k++)
			out[first + k]! += one[k]! * (1 - 0.1 * i);
	}
	return out;
}

export const wavesOf = (rate: number) => SOUNDS.map((name) => waveOf(name, rate));
