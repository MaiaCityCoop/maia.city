// The numbers of metal, wood, marble, and of what grows, is woven or settles.
import type { MarbleRow } from '../marbles';
import type { LeafRow, SheetRow } from '../sheets';
import type { BarkRow, DirtRow, LawnRow, VelvetRow } from '../soft';
import type { WoodRow } from '../woods';

export const SHEETS = {
	copper: {
		seed: 29,
		metal: '#75806f',
		bloom: '#6b9f8b',
		fresh: '#76bfa8',
		washed: '#adb39f',
		years: 0.85,
		water: [0.06, 0.8],
		run: 0.42,
		mottle: 0.8,
		dents: 0.0006,
		shine: [0.024, -0.22]
	},
	zinc: {
		seed: 31,
		metal: '#8f9ba6',
		bloom: '#98a3a8',
		fresh: '#9fb0bd',
		washed: '#b0b2ab',
		years: 0.6,
		water: [0.08, 0.3],
		run: 0.45,
		mottle: 0.6,
		dents: 0.0004,
		shine: [0.0115, -0.37]
	}
} satisfies Record<string, SheetRow>;

export const GOLD = {
	seed: 37,
	leaves: 10,
	lap: 0.07,
	gold: '#ecc068',
	bole: '#d08a30',
	thin: 0.4,
	bare: 0.045,
	tone: 0.05,
	creases: 0.0001,
	shine: [0.065, -0.29]
} satisfies LeafRow;

export const WOODS = {
	oak: {
		seed: 41,
		laid: 'sheet',
		board: [0.15, 0.8],
		gap: 0,
		ring: 0.021,
		stray: 1,
		dark: 0.5,
		pore: [0.034, 0.0013],
		pores: 0.75,
		black: 0.9,
		knots: 0,
		pale: '#5d4531',
		deep: '#39271a',
		stain: '#1f150d',
		stained: 0.6,
		tone: 0,
		grit: 0.00006,
		shine: [0.0067, -0.5],
		fibre: 0.2
	},
	floorboards: {
		seed: 43,
		laid: 'boards',
		board: [0.1538, 0.8],
		gap: 0.0013,
		ring: 0.006,
		stray: 1,
		dark: 0.4,
		pore: [0.03, 0.0032],
		pores: 0.14,
		black: 0.2,
		knots: 3,
		pale: '#977350',
		deep: '#6f5030',
		stain: '#46301d',
		stained: 0.45,
		tone: 0.22,
		grit: 0.00003,
		shine: [0.0265, -0.86],
		fibre: 0.17
	},
	parquet: {
		seed: 47,
		laid: 'herringbone',
		board: [0.0283, 0.1414],
		gap: 0.0005,
		ring: 0.004,
		stray: 1,
		dark: 0.6,
		pore: [0.016, 0.0022],
		pores: 0.1,
		black: 0.3,
		knots: 0,
		pale: '#a47a4e',
		deep: '#765433',
		stain: '#5d432a',
		stained: 0.4,
		tone: 0.22,
		grit: 0.00003,
		shine: [0.0149, -0.81],
		fibre: 0.08
	}
} satisfies Record<string, WoodRow>;

export const MARBLES = {
	marbleRed: {
		seed: 53,
		ground: '#7f4438',
		cloud: '#a06a59',
		clouds: [0.13, 0.55, 0.5],
		lumps: [0.022, 0.4],
		vein: '#c08e7c',
		veins: [0.3, 0.07, 0.75],
		hairs: [0.07, 0.45],
		flecks: 0.4,
		level: 1,
		shine: [0.0225, 0.32]
	},
	marbleGrey: {
		seed: 59,
		ground: '#a3a5a7',
		cloud: '#8f9193',
		clouds: [0.3, 0.5, 0.45],
		lumps: [0.04, 0.05],
		vein: '#555659',
		veins: [0.45, 0.07, 1],
		hairs: [0.1, 0.5],
		flecks: 0.65,
		level: 1.8,
		shine: [0.0245, -0.23]
	},
	marbleWhite: {
		seed: 61,
		ground: '#e6e3dc',
		cloud: '#d5d2ca',
		clouds: [0.2, 0.6, 0.3],
		lumps: [0.05, 0],
		vein: '#96958c',
		veins: [0.45, 0.06, 0.8],
		hairs: [0.12, 0.4],
		flecks: 0.2,
		level: 1,
		shine: [0.08, -0.66]
	}
} satisfies Record<string, MarbleRow>;

export const LAWN = {
	seed: 67,
	blades: 34000,
	blade: [0.026, 0.0044],
	tall: 0.0014,
	greens: ['#6f8440', '#7b8f4a', '#5f7338', '#828f5a', '#748b40'],
	straw: '#9c9a58',
	dry: 0.1,
	earth: '#4a5230',
	tone: 0.26,
	shade: 0.4,
	shine: [0.033, 0.07]
} satisfies LawnRow;

export const BARK = {
	seed: 71,
	plate: 0.026,
	long: 4.5,
	deep: 0.0055,
	lifted: 0.45,
	weave: 0.012,
	bark: '#6b6256',
	pale: '#a09485',
	crack: '#352d26',
	tone: 0.16,
	shade: 0.6,
	shine: [0.0158, -0.79]
} satisfies BarkRow;

export const VELVET = {
	seed: 73,
	cloth: '#7d1a22',
	tuft: 0.0016,
	tone: 0.05,
	tall: 0.00008,
	stroked: [0.06, 0.03],
	shine: [0.03, -0.13]
} satisfies VelvetRow;

export const DIRT = {
	seed: 79,
	dust: '#c9c1b1',
	dark: '#1d1a16',
	speck: [0.006, 0.26],
	drops: [0.09, 0.2, 0.7],
	run: [0.06, 0.6],
	clouds: 0.2,
	shine: [0.1, 0.78]
} satisfies DirtRow;
