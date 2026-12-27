// The numbers of plaster, of what is made of many small stones, and of the roof.
import type { CoatRow } from '../coats';
import type { AsphaltRow, GraniteRow, GravelRow } from '../grains';
import type { TilesRow } from '../roof';

export const COATS = {
	plaster: {
		seed: 3,
		sand: [0.0055, 0.0007, 0.17],
		patchy: 0.8,
		pits: [0.42, 0.34],
		trowel: [0.3, 0.0006, 0.2],
		paint: '#d8d0bc',
		second: '#c6bba6',
		clouds: [0.35, 0.85, 7],
		rain: 0.25,
		washed: 0.4,
		dirt: '#a19580',
		cracks: [2, 0.6, 0.0013],
		shine: [0.004, -0.3]
	},
	plasterRough: {
		seed: 5,
		sand: [0.0075, 0.001, 0.27],
		patchy: 0.85,
		pits: [0.45, 0.5],
		trowel: [0.35, 0.0006, 0.12],
		paint: '#cdc3b1',
		second: '#b8ae99',
		clouds: [0.32, 0.7, 1.5],
		rain: 0.4,
		washed: 0.15,
		dirt: '#8f8468',
		cracks: [0, 0.4, 0.002],
		shine: [0.016, -0.35]
	},
	stucco: {
		seed: 8,
		sand: [0.0045, 0.00025, 0.012],
		patchy: 0.4,
		pits: [0.03, 0.06],
		trowel: [0.24, 0.0004, 0.1],
		paint: '#efebe1',
		second: '#e0dbce',
		clouds: [0.36, 0.95, 1.5],
		rain: 0,
		washed: 0.5,
		dirt: '#cfc6b4',
		cracks: [0, 0.4, 0.002],
		shine: [0.024, -0.5]
	}
} satisfies Record<string, CoatRow>;

export const ASPHALTS = {
	asphalt: {
		seed: 11,
		chips: [0.0095],
		bare: 0.75,
		tall: 0.0005,
		bitumen: '#525150',
		stone: '#7e7d7a',
		tone: 0.32,
		white: 0.004,
		pits: 0.035,
		worn: [0.3, 0.3],
		patches: [0, 1, 0],
		seams: 0,
		cracks: [0, 0.5, 0.003],
		shine: [0.031, -0.35],
		blots: [0.3, 0]
	},
	asphaltPatched: {
		seed: 13,
		chips: [0.014],
		bare: 0.5,
		tall: 0.002,
		bitumen: '#535251',
		stone: '#666461',
		tone: 0.1,
		white: 0.006,
		pits: 0.004,
		worn: [0.4, 0.25],
		patches: [20, 1, 0.12],
		seams: 0.25,
		cracks: [9, 1.6, 0.004],
		shine: [0.04, 0.95],
		blots: [0.5, 0.15]
	}
} satisfies Record<string, AsphaltRow>;

export const GRANITE = {
	seed: 17,
	grain: 0.006,
	quartz: 0.42,
	mica: 0.17,
	feldspar: '#cfcbc1',
	grey: '#a09d96',
	black: '#4c4a45',
	tone: 0.22,
	worn: 0.00016,
	shine: [0.014, -0.4]
} satisfies GraniteRow;

export const GRAVEL = {
	seed: 19,
	stone: [0.0064, 0.004],
	tall: 0.0008,
	colours: ['#c2b8a4', '#b7ad9a', '#cbc1ad', '#aaa08d', '#bdb49f'],
	tone: 0.26,
	shade: 0.8,
	shine: [0.024, -0.95]
} satisfies GravelRow;

export const TILES = {
	seed: 23,
	across: 10,
	rows: 12,
	arc: 0.24,
	thick: 0.013,
	gap: 0.0022,
	slip: 0.035,
	askew: 0.002,
	clay: ['#a4563c', '#a86048', '#99523f', '#ab6549', '#945548'],
	tone: 0.13,
	burnt: 0.1,
	pressed: 0.09,
	iron: 0.8,
	soot: 0.5,
	moss: 0.15,
	lichen: 0.03,
	shade: 0.8,
	grit: 0.0002,
	shine: [0.022, 0.37]
} satisfies TilesRow;
