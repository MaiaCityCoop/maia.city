// How each photograph becomes the Munich surface: which one, how evenly it is lit, how strong its
// colours and bumps are, and how its size in metres was found.
import type { MaterialName } from '../../engine/materials/names';
import type { SourceName } from './sources';

export type Recipe = {
	from: SourceName;
	/** How the size in metres was found. */
	size: string;
	/** How much of the uneven light is taken out: 0 keeps the photo, 1 makes every corner alike. */
	even?: number;
	/** Strength of the colour differences and of light against dark, 1 as photographed. */
	hues?: number;
	contrast?: number;
	/** Strength of the bumps and of the differences in shine. */
	bumps?: number;
	shine?: number;
	/** Metres of relief taken from the height map, where the library's bumps are empty. */
	grain?: number;
	/** Where the joints between courses lie in the photo, from its top, or between boards from its
	 * left. They are moved onto an even grid, so that every course can slide on its own. */
	courses?: readonly number[];
	boards?: readonly number[];
	/** Turned a quarter, so that every wood's grain runs up. */
	turned?: boolean;
	/** What code adds to the photograph; the names are in grow.ts. */
	grown?: 'slabs' | 'tiles' | 'leaf' | 'runs' | 'pores' | 'dirt';
	/** The library's own bump map lies on its side. */
	fallen?: boolean;
	/** Pale joints stay pale: the colour is reached by strengthening it, not by a cast over all. 0 to 1. */
	joints?: number;
	/** How wide an unevenness still counts as light and is taken out, in repeats. */
	over?: number;
	/** What is not as in Munich, said openly. */
	note?: string;
};

const even = (n: number, first: number) => Array.from({ length: n }, (_, i) => first + i / n);
const seen = (what: string) => `counted in the photo: ${what}`;

/** The pattern the surfaces grown by code are held to. It lies with what the bake has downloaded and
 * not among the assets, so that no photograph can ever ship with the city. */
export const FILE = new URL('../../.cache/materials/photos.bin', import.meta.url).pathname;

export const RECIPES: Record<MaterialName, Recipe> = {
	brick: {
		from: 'redBrick',
		size: seen('30 courses of 8.5 cm'),
		even: 0.8,
		hues: 0.75,
		courses: even(30, 0.0038),
		note: 'medieval brick from elsewhere, scaled to the course height of the Frauenkirche'
	},
	plaster: {
		from: 'plasterWall',
		size: 'by the brush and trowel marks',
		even: 0.9,
		hues: 1.3,
		contrast: 1.2
	},
	plasterRough: {
		from: 'roughPlaster',
		size: 'by the grain, 2 to 5 mm',
		even: 1,
		over: 0.045,
		contrast: 0.85
	},
	stucco: { from: 'fineStucco', size: 'by the trowel marks', even: 0.7 },
	sandstone: {
		from: 'sandstone',
		size: seen('5 courses of 48 cm'),
		even: 0.8,
		hues: 0.25,
		courses: [0.027, 0.197, 0.396, 0.594, 0.795]
	},
	ashlar: {
		from: 'ashlar',
		size: seen('5 courses of 40 cm'),
		even: 0.6,
		contrast: 1.3,
		bumps: 1.6,
		courses: even(5, -0.003)
	},
	tufa: {
		from: 'pittedBlocks',
		size: seen('5 courses of 40 cm'),
		even: 0.8,
		contrast: 0.8,
		fallen: true,
		grown: 'pores',
		courses: [0.2, 0.402, 0.607, 0.808, 0.996],
		note: 'old limestone blocks from elsewhere, the holes of the tufa are grown here'
	},
	setts: {
		from: 'setts',
		size: seen('12 rows of 12.5 cm'),
		courses: [0.037, 0.121, 0.201, 0.283, 0.369, 0.451, 0.533, 0.615, 0.697, 0.779, 0.863, 0.951],
		even: 0.7,
		joints: 1,
		hues: 0.75,
		contrast: 0.9
	},
	settsFan: {
		from: 'arcs',
		size: seen('two arcs of 1.3 m, setts of 8 cm'),
		even: 0.6,
		hues: 0.6,
		contrast: 0.85
	},
	slabs: {
		from: 'paving',
		size: seen('3 by 6 slabs of 67 by 33 cm'),
		even: 0.8,
		hues: 0.6,
		grown: 'slabs',
		note: 'joints and wear are photographed on stone-chip paving, the grain is photographed granite, the tone of each slab is grown here'
	},
	granite: {
		from: 'granite',
		size: 'by the grains, 3 to 10 mm',
		grain: 0.0009,
		even: 0.8,
		hues: 0.6,
		contrast: 0.8
	},
	asphalt: { from: 'asphalt', size: 'by the chippings, 5 to 11 mm', even: 0.8, contrast: 0.9 },
	asphaltPatched: {
		from: 'road',
		size: 'by the width of the patches, about 1 m',
		even: 0.55,
		hues: 0.12,
		contrast: 0.7
	},
	tiles: {
		from: 'redPlaster',
		size: 'grown to the plain tile of 18 by 38 cm, laid double',
		grown: 'tiles',
		note: 'no free photograph of a Munich plain tile roof was found: shape, overlap and the tone of each tile are grown here, the skin of the clay is photographed plaster'
	},
	copper: {
		from: 'greenCopper',
		size: 'by the drops, 5 to 12 cm',
		even: 0.7,
		hues: 0.35,
		contrast: 0.85,
		grown: 'runs'
	},
	zinc: {
		from: 'greyMetal',
		size: 'by the drops, 5 to 12 cm',
		even: 0.7,
		hues: 0.35,
		contrast: 0.8,
		grown: 'runs'
	},
	oak: {
		from: 'wood',
		size: 'by the pores, 2 to 10 mm long',
		even: 0.7,
		hues: 0.8,
		contrast: 1.05,
		turned: true,
		bumps: 1.5
	},
	floorboards: {
		from: 'boards',
		size: seen('13 boards of 15 cm'),
		boards: even(13, 0.0042),
		even: 0.5,
		hues: 0.7,
		contrast: 0.9
	},
	parquet: { from: 'herringbone', size: seen('8 zigzags of 20 cm'), even: 0.8, hues: 0.8 },
	solnhofen: {
		from: 'limestone',
		size: seen('4 courses of about 40 cm'),
		courses: [0.2075, 0.444, 0.6825, 0.996],
		even: 0.4,
		joints: 1,
		hues: 0.7,
		contrast: 1.1,
		note: 'a buff limestone floor from elsewhere, brought to the colour of Solnhofen slabs'
	},
	marbleRed: {
		from: 'marble10',
		size: 'by the veins',
		even: 0.7,
		hues: 1.6,
		contrast: 1.3,
		note: 'recoloured to the red marble of Adnet and Ruhpolding'
	},
	marbleGrey: { from: 'marble12', size: 'by the veins', even: 0.6, hues: 0.5, contrast: 0.9 },
	marbleWhite: { from: 'marble1', size: 'by the veins', even: 0.7, hues: 0.8 },
	gold: {
		from: 'goldMetal',
		size: 'grown to leaves of 8 cm',
		even: 0.8,
		hues: 0.7,
		contrast: 0.4,
		grown: 'leaf',
		note: 'the overlaps of the leaves are grown here over photographed gilt metal'
	},
	gravel: {
		from: 'gravel',
		size: 'by the stones, 4 to 12 mm',
		even: 0.9,
		hues: 0.8,
		contrast: 1.1,
		bumps: 1.6
	},
	lawn: { from: 'grass', size: 'by the blades, 3 to 5 cm', even: 0.8, hues: 0.6, contrast: 0.9 },
	bark: {
		from: 'willow',
		size: 'by the ridges, 1 to 3 cm wide',
		even: 0.8,
		hues: 0.6,
		contrast: 0.9,
		note: 'willow stands in for lime and chestnut'
	},
	velvet: { from: 'velvet', size: 'by the weave', even: 0.8 },
	glassDirt: { from: 'stains', size: 'by the drops', even: 0.7, hues: 0.5, grown: 'dirt' }
};

/** Picture quality of the colours and of the relief, 1 to 100. Loose stuff hides more loss, its
 * relief is even stored at half the size: that is what the third entry says. */
export const QUALITY: Partial<Record<MaterialName, [number, number, 'half'?]>> = {
	brick: [76, 50],
	plaster: [74, 44],
	plasterRough: [72, 42],
	stucco: [82, 60, 'half'],
	sandstone: [78, 56],
	ashlar: [86, 80],
	tufa: [72, 40],
	setts: [76, 52],
	settsFan: [76, 42],
	slabs: [70, 36],
	granite: [70, 60, 'half'],
	asphalt: [68, 52, 'half'],
	asphaltPatched: [76, 50],
	tiles: [84, 72],
	copper: [84, 66],
	zinc: [84, 68],
	parquet: [80, 76],
	solnhofen: [86, 80],
	marbleRed: [76, 36],
	marbleGrey: [76, 36],
	marbleWhite: [84, 36],
	gold: [84, 60],
	gravel: [68, 56, 'half'],
	lawn: [68, 52, 'half'],
	bark: [74, 36],
	velvet: [76, 60, 'half'],
	glassDirt: [30, 60, 'half']
};
