// What a house's mouldings are painted with: the wall's own colour, or a lighter or darker one.
// `gTrim` in glsl/front.ts comes to the same.
import { dice } from './dice';
import type { House } from './houses';

export type Rgb = [number, number, number];
const linear = (v: number) => (v / 255) ** 2.2;
export const byte = (v: number) => Math.round(Math.min(v, 1) ** (1 / 2.2) * 255);
const LIGHT = [0.72, 0.68, 0.6];

export function trimOf(h: House): Rgb {
	const seed = Math.floor(h.seed * 255);
	const same = h.style === 'rich' && dice(seed, 6, 21)[2] < 0.62;
	const light = dice(seed, 1, 5)[2] < 0.7;
	return h.wall.map((v, i) => {
		const wall = linear(v);
		return byte(same ? wall * 1.06 + 0.01 : light ? wall * 0.38 + LIGHT[i]! * 0.62 : wall * 0.8);
	}) as Rgb;
}
