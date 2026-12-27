// Which cut of a top, a jacket or a coat somebody on the measured body wears, and in what colour, as
// one sees them on the Kaufingerstrasse: pullovers and hooded ones, blazers, zipped jackets, parkas.
import type * as dye from '../colours';
import type { Cut, Fit, Legwear, Sleeves, Worn } from '../models/body';

type Dyes = Parameters<typeof dye.dyed>[0];
type Clothes = { cut: Cut; arms: Sleeves; legs: Legwear };
type Who = { woman: boolean; child: boolean; old: boolean };
export type Dressed = { worn: Worn; over: Worn; fit: Fit; dyes?: Dyes; legs?: Legwear };

/** Sweatshirts and pullovers: grey melange, navy and black, wool in the colours of earth. */
const KNITS: Dyes = [
	[0x8d9093, 9],
	[0x262b35, 10],
	[0x1f2023, 8],
	[0x55585c, 6],
	[0xcfc8b8, 5],
	[0xb09c7c, 3],
	[0x565b47, 4],
	[0x6b4a3a, 1.6],
	[0x6b2e44, 1.6],
	[0x4c6a86, 2.4],
	[0x2c5a48, 1.2],
	[0xb8862f, 1]
];
/** Blazers are navy, grey or black, now and then of tweed or linen. */
const BLAZERS: Dyes = [
	[0x262c3b, 10],
	[0x1d1e22, 6],
	[0x46494f, 6],
	[0x74777b, 3],
	[0x8c7a5f, 2],
	[0xb9ab92, 1.4]
];
/** Parkas are olive, navy, black or sand. */
const PARKAS: Dyes = [
	[0x4b5138, 9],
	[0x272c3a, 8],
	[0x1e1f22, 7],
	[0x9d8c6c, 4],
	[0x6b7057, 2],
	[0x7c2f2c, 1]
];

/** Of a list of shares, the first whose sum reaches `at`. */
function drawn<T extends string>(shares: readonly (readonly [T, number])[], at: number): T | '' {
	let sum = 0;
	for (const [name, share] of shares) if (at < (sum += share)) return name;
	return '';
}

/** `a` picks the cut, `b` the trousers; both from 0 to 1 and the same for this person always. */
export function dressed(clothes: Clothes, who: Who, a: number, b: number): Dressed {
	const { woman, child, old } = who;
	const long = clothes.arms === 'long';
	const slim = child ? 0.3 : old ? 0.12 : woman ? 0.56 : 0.4;
	const fit: Fit = b < slim ? 'slim' : b > (woman ? 0.8 : 0.92) ? 'wide' : '';
	const out: Dressed = { worn: '', over: '', fit };
	if (clothes.cut === 'shirt') {
		const hood = child ? 0.42 : old ? 0.03 : 0.22;
		const collar = child ? 0.1 : clothes.arms === 'none' ? 0 : woman ? 0.16 : 0.36;
		const inBelt = child || clothes.legs === 'shorts' ? 0 : woman ? 0.2 : 0.1;
		out.worn = long
			? drawn(
					[
						['collar', collar],
						['tucked', inBelt],
						['hood', hood],
						['knit', 0.34]
					] as const,
					a
				)
			: drawn(
					[
						['collar', collar],
						['tucked', inBelt]
					] as const,
					a
				);
		if (out.worn === 'hood' || out.worn === 'knit') out.dyes = KNITS;
	} else if (clothes.cut === 'jacket') {
		const lapel = child ? 0 : old ? 0.34 : 0.24;
		out.over = drawn(
			[
				['lapel', lapel],
				['hood', child ? 0.7 : old ? 0.1 : 0.28]
			] as const,
			a
		);
		if (out.over === 'lapel') out.dyes = BLAZERS;
	} else if (clothes.cut === 'coat') {
		out.over = drawn([['hood', old ? 0.22 : 0.42]] as const, a);
		if (out.over === 'hood') out.dyes = PARKAS;
		// Leggings go under what hangs to the knee.
		if (woman && !old && (a * 7) % 1 < 0.2) out.legs = 'tights';
	}
	return out;
}
