// Who one is, as a row of numbers. Nothing here has a default that is meant as "normal": the row
// comes from whoever looks, and a name alone is enough to draw one of the many that there are.
import type { Vector3, Vector4 } from 'three';
import type { Outfit } from './cloth/outfit';

export const SELF = [
	/** Metres in shoes; the eyes are 0.1 lower. */
	'tall',
	/** Breadth of trunk and limbs, 1 is the measure everything is modelled in. */
	'broad',
	/** Brown in the skin, 0.03 to 2, blood that shows through, and years. */
	'brown',
	'blood',
	'age',
	'freckles',
	/** Paint on the nails, 0 or 1, and its colour. */
	'polish',
	'polishR',
	'polishG',
	'polishB',
	'hairR',
	'hairG',
	'hairB',
	/** Metres the hair hangs down from the crown. */
	'hairLong',
	'coatR',
	'coatG',
	'coatB',
	'legsR',
	'legsG',
	'legsB',
	'shoesR',
	'shoesG',
	'shoesB'
] as const;
export type SelfKey = (typeof SELF)[number];
export type Self = Record<SelfKey, number>;

type RGB = readonly [number, number, number];
/** Colours cloth is dyed in, as light it gives back (linear). */
const COATS: readonly RGB[] = [
	[0.045, 0.07, 0.115],
	[0.2, 0.205, 0.2],
	[0.075, 0.1, 0.06],
	[0.31, 0.2, 0.1],
	[0.21, 0.045, 0.04],
	[0.47, 0.45, 0.4],
	[0.05, 0.05, 0.055],
	[0.36, 0.24, 0.05],
	[0.09, 0.2, 0.22]
];
const LEGS: readonly RGB[] = [
	[0.04, 0.06, 0.11],
	[0.045, 0.045, 0.05],
	[0.26, 0.2, 0.13],
	[0.12, 0.17, 0.26],
	[0.12, 0.12, 0.11]
];
const SHOES: readonly RGB[] = [
	[0.62, 0.61, 0.58],
	[0.05, 0.045, 0.045],
	[0.17, 0.085, 0.04],
	[0.11, 0.13, 0.17]
];
const HAIR: readonly RGB[] = [
	[0.015, 0.011, 0.009],
	[0.045, 0.024, 0.013],
	[0.12, 0.066, 0.03],
	[0.3, 0.19, 0.085],
	[0.3, 0.29, 0.28]
];

/** Four numbers out of a word, always the same ones for the same word. */
function seeds(word: string): () => number {
	let h = 2166136261;
	for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 16777619);
	return () => {
		h = Math.imul(h ^ (h >>> 15), 2246822507);
		h = Math.imul(h ^ (h >>> 13), 3266489909) + 0x9e3779b9;
		return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
	};
}

/** Somebody. What is given in `known` stays; everything else is drawn from the word. */
export function selfOf(word: string, known: Partial<Self> = {}): Self {
	const next = seeds(word);
	const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
	const [coat, legs, shoes, hair] = [pick(COATS), pick(LEGS), pick(SHOES), pick(HAIR)];
	const drawn: Self = {
		tall: 1.58 + next() * 0.32,
		broad: 0.9 + next() * 0.3,
		// As many shades as there are people, from the palest to the deepest.
		brown: 0.04 * 45 ** next(),
		blood: 0.8 + next() * 0.4,
		age: 18 + next() * 62,
		freckles: next() ** 3,
		polish: next() > 0.8 ? 1 : 0,
		...{ polishR: 0.36, polishG: 0.02, polishB: 0.035 },
		...{ hairR: hair[0], hairG: hair[1], hairB: hair[2], hairLong: 0.1 + next() ** 2 * 0.3 },
		...{ coatR: coat[0], coatG: coat[1], coatB: coat[2] },
		...{ legsR: legs[0], legsG: legs[1], legsB: legs[2] },
		...{ shoesR: shoes[0], shoesG: shoes[1], shoesB: shoes[2] }
	};
	return { ...drawn, ...known };
}
export const eyeOf = (self: Self): number => self.tall - 0.1;

/** For each stuff from the coat on: which weave, how rough its threads are, its shine, its fuzz. */
export function dress(self: Self, outfit: Outfit, tint: Vector3[], wear: Vector4[]): void {
	const { cloth } = outfit;
	const weave = { jersey: 0, cotton: 1, wool: 2, shell: 1 }[cloth];
	const bump = { jersey: 0.75, cotton: 0.7, wool: 1, shell: 0.18 }[cloth];
	const shine = { jersey: 0.92, cotton: 0.85, wool: 0.97, shell: 0.42 }[cloth];
	const fuzz = { jersey: 0.5, cotton: 0.3, wool: 1.1, shell: 0 }[cloth];
	const k = cloth === 'jersey' ? 1.15 : 0.9;
	tint[0]!.set(self.coatR, self.coatG, self.coatB).multiplyScalar(k);
	wear[0]!.set(weave, bump, shine, fuzz);
	tint[1]!.set(self.legsR, self.legsG, self.legsB);
	wear[1]!.set(1, 0.8, 0.86, 0.35);
	tint[2]!.set(0.5, 0.49, 0.46);
	wear[2]!.set(0, 0.6, 0.9, 0.4);
	tint[3]!.set(self.shoesR, self.shoesG, self.shoesB);
	wear[3]!.set(3, 0.7, 0.52, 0);
	tint[4]!.set(0.55, 0.54, 0.51);
	wear[4]!.set(3, 0.25, 0.7, 0);
	tint[5]!.set(self.hairR, self.hairG, self.hairB);
	wear[5]!.set(2, 0.5, 0.5, 0.4);
	tint[6]!.set(0.55, 0.55, 0.56);
	wear[6]!.set(3, 0, 0.32, 0);
	// Laces, socks and gloves.
	if (outfit.gloves) tint[7]!.set(0.05, 0.052, 0.06);
	else tint[7]!.set(0.5, 0.49, 0.47);
	wear[7]!.set(0, 1, 0.92, 0.6);
}
