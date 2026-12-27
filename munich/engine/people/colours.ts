// The colours of a crowd, counted on photographs of the Kaufingerstrasse: mostly navy, black, grey,
// white, denim and beige, and one in eight who wears something loud. Navy and denim are written
// greyer than they look, because the sky dyes them blue again. Every list is weighed, and
// everybody's own shade of it is a little lighter, darker or more washed out than their neighbour's.
import { between, chance, weigh } from './random';

type Dyes = readonly (readonly [colour: number, weight: number])[];

export const TOPS: Dyes = [
	[0xe6e4df, 21],
	[0xd9d5ca, 7],
	[0x1c1d20, 9],
	[0x2b2d31, 5],
	[0x262b35, 8],
	[0x3d4653, 4],
	[0x55585c, 6],
	[0x8d9093, 7],
	[0xb4b5b4, 5],
	[0x9db1c5, 9],
	[0x687d94, 5],
	[0xb9a88c, 4],
	[0x55593f, 3],
	[0x8f9b8a, 2],
	// Now and then a strong one.
	[0x96302e, 3],
	[0xcf867c, 3.5],
	[0xc2514a, 1.5],
	[0x2f6cb0, 3.5],
	[0x2c5a48, 1.5],
	[0x6f9d9a, 1.5],
	[0xc39a45, 0.8],
	[0x6b2e44, 1.4]
];
/** In summer one in four wears a colour one sees from afar. */
export const SUMMER_TOPS: Dyes = [
	...TOPS,
	[0xe9e7e2, 6],
	[0xd06a5c, 2.2],
	[0xd98a3f, 1.1],
	[0xc23b36, 1.8],
	[0x3f8f63, 1.3],
	[0x4a8fd0, 2.2],
	[0xd9b84a, 1.2],
	[0xb5658a, 1.3],
	[0x9fb6a0, 1.5]
];
export const DRESSES: Dyes = [
	[0x272c39, 6],
	[0x1c1d20, 5],
	[0xd8cfbf, 3],
	[0x8193a5, 3],
	[0x9a8f7c, 2],
	[0x5f6b52, 2],
	[0x9c3f3a, 1.4],
	[0xb98379, 1.6],
	[0x475c65, 1.5],
	[0xc2604f, 1.4],
	[0x3d8061, 1],
	[0xc9a24f, 0.7],
	[0xddd9d0, 1.6]
];
export const COATS: Dyes = [
	[0x202125, 8],
	[0x2b3040, 9],
	[0x3c4046, 8],
	[0x60646a, 6],
	[0x8a8d90, 3],
	[0xa08d6e, 6],
	[0xbcae95, 4],
	[0xd0cbc0, 2],
	[0x565b47, 5],
	[0x735c48, 4],
	[0x506074, 5],
	[0x6b2f3a, 2],
	[0x9c3430, 1.6]
];
export const PUFFERS: Dyes = [
	[0x1d1e22, 9],
	[0x292e3d, 9],
	[0x42464c, 6],
	[0x565c48, 5],
	[0x8f9296, 3],
	[0xb7ac97, 4],
	[0xd3d0c8, 2],
	[0x6b2f33, 2],
	[0x2f5f8c, 2.4],
	[0x2f5f66, 1.8],
	[0x9e332f, 1.6],
	[0xb47a34, 1.2]
];
export const SHIRTS: Dyes = [
	[0xe6e4df, 4],
	[0xa9bccf, 3],
	[0x1d1e21, 4],
	[0x55585c, 4],
	[0x8d9093, 3],
	[0x2d333f, 4],
	[0x7a3230, 0.8],
	[0xb9ab94, 2]
];
/** What shows where a jacket is open once it is cold: scarves and rollnecks. */
export const WARM: Dyes = [
	[0xd8d2c5, 4],
	[0x1e1f23, 5],
	[0x4b5158, 4],
	[0x333b49, 3],
	[0x8b8a88, 3],
	[0x7a5b3e, 2],
	[0x5b2630, 1.5],
	[0xa03a30, 0.8]
];
export const TROUSERS: Dyes = [
	[0x2a303a, 11],
	[0x394251, 10],
	[0x5f6e83, 7],
	[0x8697aa, 3],
	[0x1a1b1e, 13],
	[0x2f3135, 6],
	[0x55575a, 3],
	[0x9b8a6d, 5],
	[0xb9ab90, 5],
	[0xdcd8cf, 4],
	[0x4d5140, 2]
];
/** Legs are lighter in the warm half of the year: washed denim, beige, white. */
export const LIGHT_TROUSERS: Dyes = [
	[0x2a303a, 7],
	[0x3d4757, 9],
	[0x58667d, 9],
	[0x7a8aa3, 6],
	[0x97a5b5, 3],
	[0x1f2023, 9],
	[0x44464a, 4],
	[0xa3926f, 7],
	[0xbfb196, 7],
	[0xdcd8cf, 7],
	[0x5c5f4a, 3],
	[0x8d3f38, 0.7]
];
/** Tights are black, now and then grey, navy or wine red. */
export const TIGHTS: Dyes = [
	[0x17171a, 12],
	[0x35363a, 4],
	[0x262a35, 3],
	[0x4c2a30, 1]
];
export const SHOES: Dyes = [
	[0x1a1919, 7],
	[0xd8d6d1, 11],
	[0xb7b2a9, 3],
	[0x2c2622, 3],
	[0x6b4a30, 4],
	[0x55585c, 3],
	[0x323a47, 2],
	[0xa89a86, 1.5]
];
export const BAGS: Dyes = [
	[0x1b1b1e, 9],
	[0x2b2f38, 4],
	[0x3a2a20, 3],
	[0x7a5636, 3],
	[0x5b5e62, 3],
	[0x4c5342, 2],
	[0xb7a78a, 2],
	[0x7a2c2c, 0.8]
];
/** Bags from shops: white and brown paper, plastic in one loud colour. */
export const PAPER: Dyes = [
	[0xe4e2dc, 9],
	[0xa98a62, 5],
	[0x1c1d20, 3],
	[0xd9b23a, 2],
	[0xb8322e, 2],
	[0xc24f7c, 1.4],
	[0x3a7a4c, 1.2],
	[0x4b5d7a, 1.4]
];
/** Hats, umbrellas, the hood of a pram. */
export const EXTRAS: Dyes = [
	[0x1a1b1e, 8],
	[0x232833, 5],
	[0xd9d5cb, 5],
	[0x6e7378, 3],
	[0xb39b76, 3],
	[0x9c2f2a, 1.4],
	[0x2c5a48, 0.8],
	[0x4f5a6e, 2]
];

/** From the fairest to the darkest, as a camera sees them in even light: nobody is white. */
/** The film deepens dark colours, so dark skins stand here paler in colour than they come out. */
const SKINS = [0xd3ab94, 0xc89c84, 0xbb9079, 0xab826a, 0x92705b, 0x775b4b, 0x5b463b, 0x42342d];
const HAIRS: Dyes = [
	[0x1c1613, 5],
	[0x2b2019, 8],
	[0x3f2c20, 8],
	[0x574030, 7],
	[0x6f5742, 6],
	[0x8c7355, 4],
	[0xa8906c, 3],
	[0x643b27, 1.2]
];
const GREYS: Dyes = [
	[0x5c5854, 3],
	[0x85817c, 4],
	[0xaaa69f, 4],
	[0xcac7c0, 2]
];

const parts = (c: number) => [c >> 16, (c >> 8) & 255, c & 255];
const joined = (v: number[]) =>
	v.reduce((sum, x) => sum * 256 + Math.round(Math.min(Math.max(x, 0), 255)), 0);

/** One of a list, and then this person's own shade of it. */
export function dyed(list: Dyes, seed: number, salt: number): number {
	const rgb = parts(weigh(list, chance(seed, salt)));
	const light = between(0.88, 1.1, chance(seed, salt + 101));
	const pale = between(0, 0.22, chance(seed, salt + 102) ** 2);
	const grey = rgb[0]! * 0.3 + rgb[1]! * 0.59 + rgb[2]! * 0.11;
	return joined(rgb.map((v) => (v + (grey - v) * pale) * light));
}

/**
 * Skin from fair to dark, most of it fair, as in Munich; `sun` is how brown somebody has got, in
 * steps of the list.
 */
export function skinOf(seed: number, salt: number, sun = 0): number {
	const at = Math.min(chance(seed, salt) ** 3 * (SKINS.length - 1.01) + sun, SKINS.length - 1.01);
	const [a, b] = [parts(SKINS[Math.floor(at)]!), parts(SKINS[Math.floor(at) + 1]!)];
	return joined(a.map((v, i) => between(v, b[i]!, at % 1)));
}

export function hairColour(seed: number, salt: number, old: boolean, dark: boolean): number {
	if (old) return dyed(GREYS, seed, salt);
	return dark ? 0x17130f + Math.floor(chance(seed, salt) * 3) * 0x050403 : dyed(HAIRS, seed, salt);
}
