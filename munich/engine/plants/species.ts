// The trees of Munich as numbers: how tall and wide they grow, how they branch, and what the four
// seasons do to their leaves. The bake chooses and sizes trees with it, the engine grows them.
import type { Season } from '../../film/types';

export const SPECIES = [
	'lime',
	'maple',
	'plane',
	'chestnut',
	'robinia',
	'hornbeam',
	'poplar',
	'spruce',
	'birch',
	'cherry',
	'clipped',
	'bush'
] as const;
export type Species = (typeof SPECIES)[number];

/** Share of the twigs that carry grown leaves, young leaves or blossom; the rest is bare. */
export type Dress = { grown: number; young: number; bloom: number };

export type Habit = {
	/** Metres a city tree of this kind reaches, young street trees included. */
	tall: [number, number];
	/** Crown width as a share of the height. */
	wide: [number, number];
	/** The model's own size in metres; a tree is this model scaled. */
	model: { tall: number; wide: number; trunk: number };
	/** Height of the lowest branches, as a share of the height. */
	clear: number;
	/** Crown radius at 0..1 of the crown's height, as a share of the widest radius. */
	outline: number[];
	/** Main limbs, and how steeply the lowest and the highest leave the trunk (degrees from up). */
	limbs: number;
	angle: [number, number];
	/** 1: the trunk runs to the top; less: it divides at this share of the height. */
	leader: number;
	/** How far twigs hang: 0 stands out, 1 hangs straight down. */
	droop: number;
	/** Leaf cards on the whole crown and the size of one in metres. */
	cards: number;
	card: number;
	bark: 'furrowed' | 'patched' | 'white' | 'scaly';
	barkColour: number;
	/** How many different models are grown. */
	models: number;
	dress: Record<Season, Dress>;
	/** Leaf colours: young in spring, summer's darkest and lightest, and autumn from first to last. */
	young: number;
	summer: [number, number];
	autumn: number[];
	bloom: number;
};

const bare: Dress = { grown: 0, young: 0, bloom: 0 };
const full: Dress = { grown: 1, young: 0, bloom: 0 };
const seasons = (spring: Dress, autumn: number, summer: Dress = full) => ({
	spring,
	summer,
	autumn: { grown: autumn * 0.7, young: autumn * 0.3, bloom: 0 },
	winter: bare
});
const evergreen = { spring: full, summer: full, autumn: full, winter: full };

const DOME = [0.5, 0.84, 0.98, 1, 0.92, 0.72, 0.34];
const EGG = [0.6, 0.92, 1, 0.94, 0.79, 0.55, 0.22];

export const HABIT: Record<Species, Habit> = {
	lime: {
		tall: [7, 22],
		wide: [0.5, 0.66],
		model: { tall: 15, wide: 8.8, trunk: 0.27 },
		clear: 0.2,
		outline: EGG,
		limbs: 19,
		angle: [78, 24],
		leader: 0.72,
		droop: 0.35,
		cards: 2500,
		card: 0.86,
		bark: 'furrowed',
		barkColour: 0x6d6257,
		models: 2,
		dress: seasons({ grown: 0, young: 0.78, bloom: 0 }, 0.62),
		young: 0x9ab54c,
		summer: [0x415c26, 0x6b8436],
		autumn: [0x7f8a35, 0xb79a30, 0xcfa62f, 0xa77a2a],
		bloom: 0xd8d38a
	},
	maple: {
		tall: [6, 19],
		wide: [0.58, 0.78],
		model: { tall: 13, wide: 9, trunk: 0.25 },
		clear: 0.2,
		outline: DOME,
		limbs: 17,
		angle: [68, 18],
		leader: 0.55,
		droop: 0.1,
		cards: 2400,
		card: 0.88,
		bark: 'furrowed',
		barkColour: 0x665d54,
		models: 2,
		dress: seasons({ grown: 0, young: 0.6, bloom: 0.24 }, 0.66),
		young: 0x9fae45,
		summer: [0x3d5a28, 0x64803a],
		autumn: [0x8f9236, 0xd0a32c, 0xd68f27, 0xbf5f22],
		bloom: 0xc3c750
	},
	plane: {
		tall: [9, 26],
		wide: [0.62, 0.82],
		model: { tall: 18, wide: 13, trunk: 0.42 },
		clear: 0.22,
		outline: DOME,
		limbs: 18,
		angle: [74, 20],
		leader: 0.45,
		droop: 0.2,
		cards: 2700,
		card: 1.16,
		bark: 'patched',
		barkColour: 0xa39c86,
		models: 1,
		dress: seasons({ grown: 0, young: 0.42, bloom: 0 }, 0.8),
		young: 0xa5ae5e,
		summer: [0x49602f, 0x6f8543],
		autumn: [0x87893c, 0xa98c3c, 0xa3712f, 0x84592c],
		bloom: 0xb7b56a
	},
	chestnut: {
		tall: [8, 22],
		wide: [0.62, 0.82],
		model: { tall: 15, wide: 11, trunk: 0.36 },
		clear: 0.17,
		outline: [0.66, 0.96, 1, 0.94, 0.78, 0.52, 0.1],
		limbs: 18,
		angle: [82, 22],
		leader: 0.6,
		droop: 0.45,
		cards: 2300,
		card: 1.05,
		bark: 'scaly',
		barkColour: 0x6a5b50,
		models: 1,
		dress: seasons({ grown: 0.5, young: 0.24, bloom: 0.2 }, 0.52),
		young: 0x86a63f,
		summer: [0x36521f, 0x5b7730],
		autumn: [0x8c7c30, 0xb58330, 0x9c6126, 0x7d4c22],
		bloom: 0xf1e9da
	},
	robinia: {
		tall: [7, 20],
		wide: [0.48, 0.68],
		model: { tall: 14, wide: 8, trunk: 0.26 },
		clear: 0.26,
		outline: [0.42, 0.78, 0.96, 1, 0.86, 0.6, 0.16],
		limbs: 14,
		angle: [58, 18],
		leader: 0.5,
		droop: 0.25,
		cards: 1800,
		card: 0.95,
		bark: 'furrowed',
		barkColour: 0x5f544a,
		models: 1,
		dress: seasons({ grown: 0, young: 0.3, bloom: 0 }, 0.6),
		young: 0xa9bd5c,
		summer: [0x55753a, 0x86a052],
		autumn: [0x93993f, 0xb9a63a, 0xcbb444, 0xa88f34],
		bloom: 0xf3eedd
	},
	hornbeam: {
		tall: [5, 16],
		wide: [0.55, 0.78],
		model: { tall: 11, wide: 7.6, trunk: 0.2 },
		clear: 0.12,
		outline: [0.6, 0.92, 1, 0.93, 0.76, 0.48, 0.1],
		limbs: 20,
		angle: [62, 14],
		leader: 0.6,
		droop: 0.15,
		cards: 1900,
		card: 0.8,
		bark: 'furrowed',
		barkColour: 0x77716a,
		models: 1,
		dress: seasons({ grown: 0, young: 0.82, bloom: 0 }, 0.78),
		young: 0x98b548,
		summer: [0x41602a, 0x6a8539],
		autumn: [0x8b8d35, 0xc09a33, 0xb77f2d, 0x92602a],
		bloom: 0xb9bd62
	},
	poplar: {
		tall: [14, 31],
		wide: [0.15, 0.24],
		model: { tall: 24, wide: 4.6, trunk: 0.38 },
		clear: 0.03,
		outline: [0.55, 0.88, 1, 0.98, 0.86, 0.62, 0.1],
		limbs: 34,
		angle: [26, 10],
		leader: 1,
		droop: 0,
		cards: 1900,
		card: 0.9,
		bark: 'furrowed',
		barkColour: 0x6b6358,
		models: 1,
		dress: seasons({ grown: 0, young: 0.66, bloom: 0 }, 0.45),
		young: 0xa7b154,
		summer: [0x4a6630, 0x768d45],
		autumn: [0x9a9a3b, 0xc9ab36, 0xd8b53a, 0xb0872f],
		bloom: 0xb9bd62
	},
	spruce: {
		tall: [8, 28],
		wide: [0.26, 0.38],
		model: { tall: 17, wide: 5.6, trunk: 0.22 },
		clear: 0.05,
		outline: [0.96, 1, 0.8, 0.61, 0.42, 0.23, 0.02],
		limbs: 74,
		angle: [96, 60],
		leader: 1,
		droop: 0.3,
		cards: 2300,
		card: 0.82,
		bark: 'scaly',
		barkColour: 0x5f4b3d,
		models: 1,
		dress: evergreen,
		young: 0x4d6a3c,
		summer: [0x20331f, 0x3c5433],
		autumn: [0x25391f, 0x3c5433],
		bloom: 0x7c5a3a
	},
	birch: {
		tall: [7, 21],
		wide: [0.34, 0.5],
		model: { tall: 14, wide: 5.8, trunk: 0.17 },
		clear: 0.16,
		outline: [0.55, 0.9, 1, 0.9, 0.68, 0.42, 0.08],
		limbs: 22,
		angle: [58, 22],
		leader: 0.95,
		droop: 0.85,
		cards: 1300,
		card: 0.95,
		bark: 'white',
		barkColour: 0xd3cec4,
		models: 1,
		dress: seasons({ grown: 0, young: 0.84, bloom: 0 }, 0.56),
		young: 0xa5bd52,
		summer: [0x58753a, 0x839c4b],
		autumn: [0xa3a03b, 0xd2b13a, 0xe0bb3e, 0xb58a30],
		bloom: 0xb9bd62
	},
	cherry: {
		tall: [4, 9],
		wide: [0.78, 1.05],
		model: { tall: 6.5, wide: 6, trunk: 0.14 },
		clear: 0.24,
		outline: [0.62, 0.95, 1, 0.9, 0.7, 0.42, 0.1],
		limbs: 13,
		angle: [66, 24],
		leader: 0.42,
		droop: 0.15,
		cards: 1200,
		card: 0.66,
		bark: 'scaly',
		barkColour: 0x5c463c,
		models: 1,
		dress: seasons({ grown: 0, young: 0.1, bloom: 0.84 }, 0.55),
		young: 0x9c8a48,
		summer: [0x3f5a28, 0x64803a],
		autumn: [0xa98a33, 0xc9742b, 0xbb4a24, 0x8f3a22],
		bloom: 0xf0bccb
	},
	clipped: {
		tall: [5, 9],
		wide: [0.6, 0.86],
		model: { tall: 7, wide: 5.2, trunk: 0.17 },
		clear: 0.34,
		outline: [0.94, 1, 1, 1, 1, 0.97, 0.88],
		limbs: 16,
		angle: [76, 26],
		leader: 0.7,
		droop: 0.1,
		cards: 1500,
		card: 0.62,
		bark: 'furrowed',
		barkColour: 0x6d6257,
		models: 1,
		dress: seasons({ grown: 0, young: 0.82, bloom: 0 }, 0.66),
		young: 0x93b04a,
		summer: [0x405c27, 0x668035],
		autumn: [0x7f8a35, 0xb79a30, 0xcfa62f, 0xa77a2a],
		bloom: 0xd8d38a
	},
	bush: {
		tall: [1.2, 3.4],
		wide: [0.9, 1.5],
		model: { tall: 2.4, wide: 3, trunk: 0.04 },
		clear: 0.02,
		outline: [0.78, 0.97, 1, 0.95, 0.82, 0.58, 0.2],
		limbs: 12,
		angle: [58, 12],
		leader: 0.1,
		droop: 0.2,
		cards: 520,
		card: 0.52,
		bark: 'furrowed',
		barkColour: 0x5f554a,
		models: 1,
		dress: seasons({ grown: 0.2, young: 0.6, bloom: 0.06 }, 0.7),
		young: 0x8fae4a,
		summer: [0x3a5526, 0x607a35],
		autumn: [0x7c8433, 0xb0832f, 0xa35a28, 0x7f4524],
		bloom: 0xf2ecdf
	}
};

/** A steady number in 0..1 for any two numbers: a place, or a tree and a question. */
export function chance(a: number, b = 0): number {
	const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
	return v - Math.floor(v);
}
