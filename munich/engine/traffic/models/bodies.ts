// Five bodies that make up most of a German street: a hatchback, an estate, an SUV, an electric
// saloon and a delivery van. The curves follow side views of the common models in each class.
import { SIZE } from '../sim/kinds';
import type { Body } from './body';

export type CarKind = 'compact' | 'estate' | 'suv' | 'saloon' | 'van';
/** Four corners seen from outside, metres from the middle and up: low inner, low outer, high. */
export type Patch = [number, number][];
export type Face = {
	lamp: Patch;
	tail: Patch;
	/** Half width, low and high edge. */
	grille?: [number, number, number];
	intake: [number, number, number];
	/** Height of the middle of the plates, front and rear. */
	plates: [number, number];
	/** Lines between the panels on the side: metres behind the bumper. */
	doors: number[];
	spokes: number;
	mirror: number;
	rail?: boolean;
	/** A light strip all across the tail. */
	strip?: [number, number];
};

/** Pairs of numbers written in one line: '0.4 0.8, 0.9 1'. */
export const points = (text: string): [number, number][] =>
	text.split(', ').map((pair) => pair.split(' ').map(Number) as [number, number]);

const size = (kind: CarKind) => {
	const { length, width, wheel, nose, base } = SIZE[kind];
	return { length, width, wheel, axles: [nose, nose + base] as [number, number] };
};

export const BODY: Record<CarKind, Body> = {
	compact: {
		...size('compact'),
		sill: 0.21,
		lean: 0.4,
		round: [3.1, 4],
		hatch: true,
		top: points(
			'0.42 0.79, 0.8 0.885, 1.12 0.945, 1.27 0.985, 2.04 1.39, 2.35 1.448, 2.75 1.47, 3.3 1.45, 3.75 1.395, 3.95 1.36'
		),
		belt: points('0.42 0.74, 0.9 0.845, 1.27 0.9, 2 0.93, 3.2 0.97, 4 1.0'),
		plan: points('0.42 0.95, 0.86 0.995, 2.2 1, 3.5 0.995, 3.95 0.945'),
		screen: [1.27, 2.04],
		back: [4.28, 4.28],
		windows: [1.5, 3.88],
		posts: points('2.36 2.47, 3.3 3.36'),
		nose: points(
			'0.3 0.8, 0.2 0.775, 0.12 0.735, 0.07 0.7, 0.045 0.67, 0.035 0.63, 0.02 0.56, 0 0.44, 0.01 0.29, 0.05 0.21'
		),
		tail: points(
			'0.3 1.37, 0.27 1.365, 0.235 1.35, 0.225 1.325, 0.06 1.02, 0.045 0.98, 0.035 0.86, 0 0.56, 0.02 0.34, 0.09 0.25'
		)
	},
	estate: {
		...size('estate'),
		sill: 0.2,
		lean: 0.42,
		round: [3, 4],
		hatch: true,
		top: points(
			'0.42 0.74, 0.9 0.85, 1.3 0.92, 1.45 0.96, 2.3 1.375, 2.65 1.435, 3.05 1.45, 3.7 1.435, 4.2 1.385, 4.42 1.35'
		),
		belt: points('0.42 0.69, 0.9 0.81, 1.45 0.89, 2.2 0.92, 3.6 0.95, 4.5 0.97'),
		plan: points('0.42 0.94, 0.88 0.99, 2.2 1, 3.9 0.995, 4.42 0.93'),
		screen: [1.45, 2.3],
		back: [4.76, 4.76],
		windows: [1.7, 4.38],
		posts: points('2.62 2.73, 3.56 3.62'),
		nose: points(
			'0.3 0.75, 0.2 0.735, 0.12 0.7, 0.07 0.67, 0.05 0.64, 0.04 0.6, 0.02 0.53, 0 0.42, 0.01 0.28, 0.06 0.2'
		),
		tail: points(
			'0.33 1.36, 0.31 1.355, 0.28 1.34, 0.27 1.315, 0.08 0.99, 0.06 0.95, 0.04 0.85, 0 0.56, 0.02 0.33, 0.09 0.25'
		)
	},
	suv: {
		...size('suv'),
		sill: 0.29,
		lean: 0.36,
		round: [3.6, 4.4],
		hatch: true,
		clad: true,
		top: points(
			'0.42 0.98, 0.9 1.06, 1.3 1.12, 1.45 1.155, 2.16 1.56, 2.5 1.635, 2.95 1.67, 3.6 1.65, 4.15 1.59, 4.4 1.55'
		),
		belt: points('0.42 0.92, 0.9 1.01, 1.45 1.06, 2.2 1.08, 3.6 1.11, 4.5 1.14'),
		plan: points('0.42 0.96, 0.88 1, 2.2 0.99, 3.7 1, 4.4 0.945'),
		screen: [1.45, 2.16],
		back: [4.72, 4.72],
		windows: [1.66, 4.32],
		posts: points('2.52 2.63, 3.46 3.53'),
		nose: points(
			'0.28 0.99, 0.19 0.97, 0.12 0.94, 0.07 0.9, 0.05 0.86, 0.035 0.8, 0.02 0.7, 0 0.55, 0.015 0.39, 0.07 0.29'
		),
		tail: points(
			'0.31 1.55, 0.29 1.545, 0.25 1.53, 0.24 1.5, 0.07 1.16, 0.055 1.11, 0.03 0.98, 0 0.66, 0.02 0.43, 0.1 0.34'
		)
	},
	saloon: {
		...size('saloon'),
		sill: 0.19,
		lean: 0.46,
		round: [2.7, 3.2],
		top: points(
			'0.42 0.7, 0.8 0.81, 1.08 0.885, 1.22 0.93, 2.1 1.375, 2.45 1.43, 2.8 1.44, 3.15 1.415, 3.45 1.36, 4.18 1.075, 4.4 1.06'
		),
		belt: points('0.42 0.66, 0.9 0.8, 1.22 0.86, 2.2 0.91, 3.4 0.96, 4.4 1.01'),
		plan: points('0.42 0.93, 0.84 0.985, 2.2 1, 3.7 0.99, 4.35 0.92'),
		screen: [1.22, 2.1],
		back: [3.4, 4.18],
		windows: [1.5, 3.72],
		posts: points('2.55 2.63, 3.42 3.45'),
		nose: points(
			'0.28 0.71, 0.18 0.69, 0.1 0.65, 0.06 0.61, 0.045 0.58, 0.035 0.55, 0.015 0.48, 0 0.39, 0.015 0.27, 0.08 0.19'
		),
		tail: points(
			'0.2 1.06, 0.12 1.06, 0.05 1.055, 0.03 1.045, 0.025 1.02, 0.03 0.98, 0.05 0.88, 0 0.6, 0.03 0.33, 0.12 0.25'
		)
	},
	van: {
		...size('van'),
		sill: 0.28,
		lean: 0.14,
		round: [3.8, 7],
		top: points(
			'0.42 1.05, 0.75 1.16, 1.02 1.25, 1.84 2.18, 2.1 2.42, 2.5 2.56, 3.1 2.62, 5 2.62, 5.6 2.6'
		),
		belt: points('0.42 0.95, 0.9 1.08, 1.4 1.16, 2.2 1.19, 5.7 1.19'),
		plan: points('0.42 0.95, 0.9 0.99, 2 1, 5.2 1, 5.6 0.985'),
		screen: [1.02, 1.84],
		back: [5.93, 5.93],
		windows: [1.3, 2.2],
		posts: [],
		blind: 2.22,
		brow: 5.6,
		nose: points(
			'0.26 1.07, 0.18 1.05, 0.12 1.01, 0.08 0.98, 0.06 0.95, 0.05 0.9, 0.03 0.8, 0 0.55, 0.01 0.38, 0.05 0.28'
		),
		tail: points(
			'0.1 2.6, 0.08 2.595, 0.05 2.57, 0.03 2.52, 0.015 1.3, 0.01 1.2, 0.01 1.05, 0.01 0.7, 0 0.42, 0.03 0.34'
		)
	}
};

export const FACE: Record<CarKind, Face> = {
	compact: {
		lamp: points('0.47 0.6, 0.83 0.62, 0.83 0.75, 0.47 0.665'),
		tail: points('0.5 0.8, 0.84 0.8, 0.84 0.95, 0.5 0.94'),
		grille: [0.46, 0.63, 0.665],
		intake: [0.62, 0.27, 0.42],
		plates: [0.46, 0.57],
		doors: [1.3, 2.4, 3.32],
		spokes: 5,
		mirror: 0.98
	},
	estate: {
		lamp: points('0.5 0.57, 0.86 0.58, 0.86 0.7, 0.5 0.65'),
		tail: points('0.46 0.79, 0.85 0.79, 0.85 0.92, 0.46 0.89'),
		grille: [0.4, 0.4, 0.66],
		intake: [0.7, 0.24, 0.34],
		plates: [0.41, 0.6],
		doors: [1.42, 2.66, 3.62],
		spokes: 5,
		mirror: 0.97,
		rail: true
	},
	suv: {
		lamp: points('0.48 0.77, 0.88 0.79, 0.88 0.9, 0.48 0.87'),
		tail: points('0.5 0.92, 0.88 0.92, 0.88 1.05, 0.5 1.03'),
		grille: [0.38, 0.62, 0.87],
		intake: [0.7, 0.36, 0.5],
		plates: [0.52, 0.76],
		doors: [1.42, 2.56, 3.55],
		spokes: 5,
		mirror: 1.13,
		rail: true
	},
	saloon: {
		lamp: points('0.5 0.55, 0.85 0.57, 0.84 0.69, 0.5 0.6'),
		tail: points('0.44 0.84, 0.86 0.84, 0.86 0.95, 0.44 0.93'),
		intake: [0.6, 0.23, 0.33],
		plates: [0.4, 0.66],
		doors: [1.3, 2.58, 3.5],
		spokes: 9,
		mirror: 0.96
	},
	van: {
		lamp: points('0.6 0.78, 0.92 0.8, 0.92 1.0, 0.6 0.92'),
		tail: points('0.83 0.74, 0.945 0.74, 0.945 1.36, 0.83 1.36'),
		grille: [0.52, 0.72, 0.93],
		intake: [0.66, 0.34, 0.5],
		plates: [0.6, 0.62],
		doors: [1.22, 2.24, 3.6],
		spokes: 6,
		mirror: 1.35
	}
};
