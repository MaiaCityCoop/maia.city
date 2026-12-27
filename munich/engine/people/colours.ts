// The colours of a crowd, counted on photographs of the Kaufingerstrasse: mostly navy, black, grey,
// white, denim and beige, and one in eight who wears something loud. Every list is weighed, and
// everybody's own shade of it is a little lighter, darker or more washed out than their neighbour's.
import { between, chance, weigh } from './random';

type Dyes = readonly (readonly [colour: number, weight: number])[];

export const TOPS: Dyes = [
	[0xe6e4df, 21],
	[0xd9d5ca, 7],
	[0x1c1d20, 9],
	[0x2b2d31, 5],
	[0x232b3b, 8],
	[0x3a4659, 4],
	[0x55585c, 6],
	[0x8d9093, 7],
	[0xb4b5b4, 5],
	[0x9db1c6, 9],
	[0x5f7fa3, 5],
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
export const DRESSES: Dyes = [
	[0x232c42, 6],
	[0x1c1d20, 5],
	[0xd8cfbf, 3],
	[0x7f93a8, 3],
	[0x9a8f7c, 2],
	[0x5f6b52, 2],
	[0x9c3f3a, 1.4],
	[0xb98379, 1.6],
	[0x3f5f6c, 1.5]
];
export const COATS: Dyes = [
	[0x1a1b1e, 12],
	[0x22283a, 11],
	[0x33363b, 8],
	[0x55585c, 5],
	[0x9d8a6c, 5],
	[0xb5a78f, 3],
	[0x4b4f3e, 4],
	[0x6a5442, 3],
	[0x40566e, 4],
	[0x5b2630, 1.5],
	[0x8f2d2b, 0.8]
];
export const PUFFERS: Dyes = [
	[0x17181b, 14],
	[0x20273a, 9],
	[0x3a3d42, 5],
	[0x4a4f3f, 4],
	[0x8f9296, 2],
	[0xb7ac97, 2.5],
	[0x5b2a2c, 1.6],
	[0x2e5580, 1.4],
	[0xa87032, 0.6]
];
export const SHIRTS: Dyes = [
	[0xe6e4df, 8],
	[0xa9bccf, 3],
	[0x1d1e21, 4],
	[0x55585c, 3],
	[0x2a3346, 3],
	[0xb9ab94, 1]
];
/** What shows where a jacket is open once it is cold: scarves and rollnecks. */
export const WARM: Dyes = [
	[0xd8d2c5, 4],
	[0x1e1f23, 5],
	[0x4b5158, 4],
	[0x2f3c52, 3],
	[0x8b8a88, 3],
	[0x7a5b3e, 2],
	[0x5b2630, 1.5],
	[0xa03a30, 0.8]
];
export const TROUSERS: Dyes = [
	[0x27303f, 11],
	[0x35435a, 10],
	[0x5a6f8c, 7],
	[0x8497ad, 3],
	[0x1a1b1e, 13],
	[0x2f3135, 6],
	[0x55575a, 3],
	[0x9b8a6d, 5],
	[0xb9ab90, 5],
	[0xdcd8cf, 4],
	[0x4d5140, 2]
];
export const SHOES: Dyes = [
	[0x1a1919, 7],
	[0xd8d6d1, 7],
	[0x2c2622, 3],
	[0x6b4a30, 4],
	[0x55585c, 3],
	[0x2f3a4e, 2],
	[0xa89a86, 1.5]
];
export const BAGS: Dyes = [
	[0x1b1b1e, 9],
	[0x2a2f3a, 4],
	[0x3a2a20, 3],
	[0x7a5636, 3],
	[0x5b5e62, 3],
	[0x4c5342, 2],
	[0xb7a78a, 2],
	[0x7a2c2c, 0.8]
];
/** Hats, umbrellas, paper bags, the hood of a pram. */
export const EXTRAS: Dyes = [
	[0x1a1b1e, 8],
	[0x20283b, 5],
	[0xd9d5cb, 5],
	[0x6e7378, 3],
	[0xb39b76, 3],
	[0x9c2f2a, 1.4],
	[0x2c5a48, 0.8],
	[0x4a5b78, 2]
];

const SKINS = [0xe8cbb8, 0xe0bda6, 0xd4ab91, 0xc5987d, 0xad7f65, 0x8f654d, 0x6b4939, 0x4a342a];
const HAIRS: Dyes = [
	[0x1c1613, 5],
	[0x2b2019, 8],
	[0x3f2c20, 8],
	[0x574030, 7],
	[0x755a41, 6],
	[0x98784f, 4],
	[0xb7975f, 3],
	[0x6a3a22, 1.2]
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

/** Skin from fair to dark, most of it fair, as in Munich. */
export function skinOf(seed: number, salt: number): number {
	const at = chance(seed, salt) ** 3 * (SKINS.length - 1.01);
	const [a, b] = [parts(SKINS[Math.floor(at)]!), parts(SKINS[Math.floor(at) + 1]!)];
	return joined(a.map((v, i) => between(v, b[i]!, at % 1)));
}

export function hairColour(seed: number, salt: number, old: boolean, dark: boolean): number {
	if (old) return dyed(GREYS, seed, salt);
	return dark ? 0x17130f + Math.floor(chance(seed, salt) * 3) * 0x050403 : dyed(HAIRS, seed, salt);
}
