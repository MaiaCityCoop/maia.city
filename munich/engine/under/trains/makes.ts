// The two kinds of trains under Munich in numbers. The U-Bahn is the C train: six cars one can walk
// through, 115.06 m long and 2.90 m wide, three doors a side with 1.40 m between their leaves
// (maker's datasheet). The S-Bahn is the class 423: units of four cars, 67.40 m long, 3.02 m wide,
// 3.785 m high, floor at 0.995 m (Wikipedia). Where windows and seats lie, and the paint, is from
// memory and to be checked against a photograph.
import type { P3, Stuff } from '../form';
import { S_HEAD, S_MIDDLE, U_CAR } from '../cars';

/** sRGB to the linear light the shader counts in. */
export const paint = (hex: number): P3 =>
	[16, 8, 0].map((s) => {
		const v = ((hex >> s) & 255) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	}) as P3;

export type Make = {
	/** Half the body and half its height profile: right half, from the sill to the middle of the roof. */
	long: number;
	profile: [number, number][];
	/** Floor, ceiling, and where the panes begin and end. */
	floor: number;
	ceiling: number;
	glass: [number, number];
	/** Middles of the doors ahead of the body's middle, and the width of their opening. */
	doors: number[];
	wide: number;
	/** Metres of cab in front that has no seats and a slanted face; 0 for a middle car. */
	cab: number;
	/** How far the face leans back from the foot to the roof, and how far its sides sweep back. */
	lean: number;
	sweep: number;
	/** What the skin is made of under, beside and over the panes, and the door leaves. */
	low: Stuff;
	band: Stuff;
	high: Stuff;
	leaf: Stuff;
	face: Stuff;
	mask: Stuff;
	inner: Stuff;
	seat: Stuff;
	ground: Stuff;
	pole: Stuff;
};

const gloss = (hex: number, rough = 0.28): Stuff => ({ colour: paint(hex), rough });
const inside = (hex: number, rough = 0.5, more: Partial<Stuff> = {}): Stuff => ({
	colour: paint(hex),
	rough,
	inside: 1,
	...more
});

const U: Omit<Make, 'long' | 'cab'> = {
	profile: [
		[1.36, 0.42],
		[1.44, 0.62],
		[1.45, 1.2],
		[1.45, 1.78],
		[1.41, 2.62],
		[1.35, 2.95],
		[1.2, 3.22],
		[0.85, 3.44],
		[0, 3.55]
	],
	...{ floor: 1.04, ceiling: 3.12, glass: [1.78, 2.72], doors: [6.2, 0, -6.2], wide: 1.4 },
	...{ lean: 0.55, sweep: 0.34 },
	low: gloss(0x2a5488),
	band: gloss(0xced2d5),
	high: gloss(0xced2d5),
	leaf: gloss(0x2a5488),
	face: gloss(0x2a5488),
	mask: gloss(0x0b0c0e, 0.08),
	inner: inside(0xd8d6cf, 0.55),
	seat: inside(0x34588c, 0.92, { grain: 4 }),
	ground: inside(0x5b6066, 0.6, { grain: 3 }),
	pole: inside(0xc9ccce, 0.25, { metal: 1 })
};

const S: Omit<Make, 'long' | 'cab' | 'doors'> = {
	profile: [
		[1.4, 0.42],
		[1.5, 0.6],
		[1.51, 1.15],
		[1.51, 1.86],
		[1.47, 2.72],
		[1.41, 3.02],
		[1.22, 3.36],
		[0.8, 3.62],
		[0, 3.74]
	],
	...{ floor: 1.0, ceiling: 3.16, glass: [1.86, 2.84], wide: 1.3, lean: 0.62, sweep: 0.42 },
	low: gloss(0xb3110f),
	band: gloss(0xb3110f),
	high: gloss(0xb3110f),
	leaf: gloss(0xd2d5d4),
	face: gloss(0xb3110f),
	mask: gloss(0x0b0c0e, 0.08),
	inner: inside(0xd5d7d6, 0.55),
	seat: inside(0x3a5384, 0.92, { grain: 4 }),
	ground: inside(0x62666a, 0.6, { grain: 3 }),
	pole: inside(0xc9ccce, 0.25, { metal: 1 })
};

export const MAKES: Record<'u-head' | 'u-middle' | 's-head' | 's-middle', Make> = {
	'u-head': { ...U, long: U_CAR, cab: 1.9, doors: [5.2, 0, -6.2] },
	'u-middle': { ...U, long: U_CAR, cab: 0 },
	's-head': { ...S, long: S_HEAD - 0.09, cab: 2.1, doors: [4.6, -0.6, -5.9] },
	's-middle': { ...S, long: S_MIDDLE - 0.09, cab: 0, doors: [4.9, 0, -4.9] }
};
