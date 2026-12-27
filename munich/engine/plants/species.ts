// The trees of Munich as numbers: how tall and wide they grow, how they branch, and what the four
// seasons do to their leaves. The bake chooses and sizes trees with it, the engine grows them.
import type { Season } from '../../film/types';
import type { Shape } from './grow';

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
		cards: 2150,
		card: 0.68,
		bark: 'furrowed',
		barkColour: 0x544f45,
		models: 2,
		dress: seasons({ grown: 0, young: 0.78, bloom: 0 }, 0.62),
		young: 0x8c9c4a,
		summer: [0x536036, 0x899452],
		autumn: [0x7b843a, 0xad9439, 0xc3a03c, 0x9d7834],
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
		cards: 2100,
		card: 0.72,
		bark: 'furrowed',
		barkColour: 0x4f4a41,
		models: 2,
		dress: seasons({ grown: 0, young: 0.6, bloom: 0.24 }, 0.66),
		young: 0x8f9a45,
		summer: [0x4e5d36, 0x808d4b],
		autumn: [0x87893a, 0xc19c39, 0xc48b36, 0xa8602f],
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
		cards: 2300,
		card: 0.9,
		bark: 'patched',
		barkColour: 0x8b8672,
		models: 1,
		dress: seasons({ grown: 0, young: 0.42, bloom: 0 }, 0.8),
		young: 0x959c5a,
		summer: [0x5e683e, 0x929b61],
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
		cards: 2050,
		card: 0.86,
		bark: 'scaly',
		barkColour: 0x574a40,
		models: 1,
		dress: seasons({ grown: 0.5, young: 0.24, bloom: 0.2 }, 0.52),
		young: 0x7a9040,
		summer: [0x46532d, 0x788246],
		autumn: [0x857838, 0xa98139, 0x92622f, 0x754c29],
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
		cards: 1450,
		card: 0.78,
		bark: 'furrowed',
		barkColour: 0x50463c,
		models: 1,
		dress: seasons({ grown: 0, young: 0.3, bloom: 0 }, 0.6),
		young: 0x99a95a,
		summer: [0x667448, 0xa3ab6b],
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
		cards: 1735,
		card: 0.66,
		bark: 'furrowed',
		barkColour: 0x625d56,
		models: 1,
		dress: seasons({ grown: 0, young: 0.82, bloom: 0 }, 0.78),
		young: 0x8a9d48,
		summer: [0x516032, 0x86904a],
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
		card: 0.7,
		bark: 'furrowed',
		barkColour: 0x574f46,
		models: 1,
		dress: seasons({ grown: 0, young: 0.66, bloom: 0 }, 0.45),
		young: 0x98a154,
		summer: [0x5e6543, 0x9ba06b],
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
		cards: 2180,
		card: 0.7,
		bark: 'scaly',
		barkColour: 0x4f4036,
		models: 1,
		dress: evergreen,
		young: 0x4a5f3c,
		summer: [0x3a4836, 0x5a6c4e],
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
		cards: 1215,
		card: 0.76,
		bark: 'white',
		barkColour: 0xb4aea2,
		models: 1,
		dress: seasons({ grown: 0, young: 0.84, bloom: 0 }, 0.56),
		young: 0x97a853,
		summer: [0x627249, 0x98a960],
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
		cards: 1080,
		card: 0.55,
		bark: 'scaly',
		barkColour: 0x4e3c34,
		models: 1,
		dress: seasons({ grown: 0, young: 0.1, bloom: 0.84 }, 0.55),
		young: 0x8e7d48,
		summer: [0x515d38, 0x848d4b],
		autumn: [0xa0873a, 0xb97638, 0xa95033, 0x84402c],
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
		cards: 1360,
		card: 0.51,
		bark: 'furrowed',
		barkColour: 0x544f45,
		models: 1,
		dress: seasons({ grown: 0, young: 0.82, bloom: 0 }, 0.66),
		young: 0x869a48,
		summer: [0x515e34, 0x868f4b],
		autumn: [0x7b843a, 0xad9439, 0xc3a03c, 0x9d7834],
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
		cards: 505,
		card: 0.42,
		bark: 'furrowed',
		barkColour: 0x4f463d,
		models: 1,
		dress: seasons({ grown: 0.2, young: 0.6, bloom: 0.06 }, 0.7),
		young: 0x82984a,
		summer: [0x4a5838, 0x80894c],
		autumn: [0x7c8433, 0xb0832f, 0xa35a28, 0x7f4524],
		bloom: 0xf2ecdf
	}
};

/** How uneven the crowns of a kind are: a clipped lime is a box, a robinia a few loose clouds. */
export const SHAPE: Record<Species, Shape> = {
	lime: { uneven: 0.2, masses: 0.34, bare: 0.12 },
	maple: { uneven: 0.24, masses: 0.4, bare: 0.14 },
	plane: { uneven: 0.26, masses: 0.42, bare: 0.14 },
	chestnut: { uneven: 0.16, masses: 0.32, bare: 0.12 },
	robinia: { uneven: 0.42, masses: 0.75, bare: 0.24 },
	hornbeam: { uneven: 0.2, masses: 0.34, bare: 0.1 },
	poplar: { uneven: 0.34, masses: 0.5, bare: 0.1 },
	spruce: { uneven: 0.3, masses: 0.3, bare: 0 },
	birch: { uneven: 0.34, masses: 0.6, bare: 0.18 },
	cherry: { uneven: 0.26, masses: 0.45, bare: 0.14 },
	clipped: { uneven: 0.06, masses: 0.25, bare: 0.12 },
	bush: { uneven: 0.36, masses: 0.7, bare: 0.06 }
};

/** A steady number in 0..1 for any two numbers: a place, or a tree and a question. */
export function chance(a: number, b = 0): number {
	const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
	return v - Math.floor(v);
}
