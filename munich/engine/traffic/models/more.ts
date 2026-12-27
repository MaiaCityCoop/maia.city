// A second body for each kind of car, or every street would be parked full of twins. Length, width,
// wheels and the driver's place are those of the kind, so whoever gets in finds the same seat.
import { BODY, type CarKind, FACE, type Face, points } from './bodies';
import type { Body } from './body';

type Twin = { kind: CarKind; body: Partial<Body>; face: Partial<Face> };
export type More = 'hatch' | 'touring' | 'cross' | 'limousine' | 'crew';

export const MORE: Record<More, Twin> = {
	/** An older hatchback: upright tail, thick rear pillar. */
	hatch: {
		kind: 'compact',
		body: {
			top: points(
				'0.42 0.82, 0.8 0.9, 1.1 0.955, 1.24 0.99, 1.98 1.385, 2.3 1.45, 2.8 1.475, 3.4 1.46, 3.8 1.42, 3.95 1.39'
			),
			belt: points('0.42 0.77, 0.9 0.86, 1.24 0.915, 2 0.935, 3.2 0.955, 4 0.975'),
			screen: [1.24, 1.98],
			windows: [1.46, 3.62],
			posts: points('2.34 2.44, 3.28 3.34'),
			nose: points(
				'0.3 0.83, 0.2 0.81, 0.11 0.775, 0.06 0.74, 0.04 0.7, 0.03 0.65, 0.015 0.57, 0 0.45, 0.02 0.3, 0.06 0.22'
			),
			tail: points(
				'0.26 1.4, 0.23 1.395, 0.19 1.38, 0.18 1.35, 0.07 1.02, 0.055 0.98, 0.04 0.86, 0 0.56, 0.02 0.34, 0.09 0.25'
			)
		},
		face: {
			lamp: points('0.45 0.58, 0.83 0.6, 0.81 0.77, 0.45 0.74'),
			tail: points('0.56 0.78, 0.84 0.78, 0.82 1, 0.58 0.98'),
			grille: [0.41, 0.62, 0.71],
			intake: [0.55, 0.28, 0.4],
			plates: [0.47, 0.67],
			doors: [1.3, 2.39, 3.34],
			spokes: 7
		}
	},
	/** An estate with a tall grille and upright tail lamps. */
	touring: {
		kind: 'estate',
		body: {
			top: points(
				'0.42 0.79, 0.9 0.87, 1.3 0.93, 1.45 0.965, 2.3 1.38, 2.65 1.44, 3.1 1.46, 3.8 1.45, 4.25 1.41, 4.45 1.37'
			),
			belt: points('0.42 0.74, 0.9 0.83, 1.45 0.89, 2.2 0.915, 3.6 0.935, 4.5 0.95'),
			windows: [1.7, 4.36],
			posts: points('2.6 2.7, 3.5 3.57'),
			nose: points(
				'0.26 0.79, 0.17 0.775, 0.09 0.745, 0.05 0.71, 0.035 0.67, 0.03 0.62, 0.015 0.54, 0 0.42, 0.01 0.28, 0.06 0.2'
			)
		},
		face: {
			lamp: points('0.44 0.6, 0.87 0.61, 0.86 0.715, 0.44 0.7'),
			tail: points('0.62 0.66, 0.87 0.66, 0.85 0.99, 0.68 0.99'),
			grille: [0.34, 0.42, 0.7],
			plates: [0.4, 0.74],
			doors: [1.42, 2.64, 3.6],
			spokes: 10
		}
	},
	/** An SUV whose roof falls away like a coupé's. */
	cross: {
		kind: 'suv',
		body: {
			top: points(
				'0.42 0.97, 0.9 1.05, 1.3 1.11, 1.45 1.15, 2.16 1.55, 2.5 1.625, 2.95 1.655, 3.5 1.62, 4 1.51, 4.4 1.38'
			),
			windows: [1.66, 4.2],
			posts: points('2.52 2.63, 3.4 3.47'),
			tail: points(
				'0.3 1.385, 0.28 1.38, 0.24 1.36, 0.225 1.33, 0.07 1.17, 0.055 1.12, 0.03 0.98, 0 0.66, 0.02 0.43, 0.1 0.34'
			)
		},
		face: {
			lamp: points('0.44 0.81, 0.88 0.84, 0.88 0.92, 0.44 0.88'),
			tail: points('0.3 1, 0.89 0.99, 0.89 1.07, 0.3 1.06'),
			grille: [0.4, 0.56, 0.8],
			plates: [0.48, 0.8],
			doors: [1.42, 2.56, 3.5],
			spokes: 7,
			rail: false
		}
	},
	/** The classic one with a bonnet, a cabin and a boot. */
	limousine: {
		kind: 'saloon',
		body: {
			top: points(
				'0.42 0.76, 0.9 0.87, 1.22 0.925, 1.34 0.95, 2.15 1.375, 2.5 1.43, 2.85 1.44, 3.15 1.42, 3.4 1.37, 3.95 1.09, 4.4 1.05'
			),
			belt: points('0.42 0.71, 0.9 0.82, 1.4 0.875, 2.2 0.905, 3.4 0.935, 4.4 0.97'),
			screen: [1.34, 2.15],
			back: [3.36, 3.96],
			windows: [1.6, 3.68],
			posts: points('2.58 2.68, 3.4 3.44'),
			nose: points(
				'0.28 0.77, 0.18 0.755, 0.1 0.72, 0.06 0.69, 0.045 0.65, 0.035 0.6, 0.015 0.53, 0 0.42, 0.015 0.28, 0.07 0.2'
			),
			tail: points(
				'0.2 1.045, 0.12 1.04, 0.06 1.03, 0.04 1.01, 0.03 0.98, 0.03 0.94, 0.03 0.84, 0 0.58, 0.03 0.33, 0.12 0.25'
			)
		},
		face: {
			lamp: points('0.46 0.57, 0.85 0.585, 0.84 0.705, 0.46 0.68'),
			tail: points('0.5 0.77, 0.86 0.77, 0.85 0.92, 0.5 0.9'),
			grille: [0.34, 0.45, 0.68],
			intake: [0.6, 0.24, 0.36],
			plates: [0.4, 0.6],
			doors: [1.4, 2.63, 3.52],
			spokes: 5
		}
	},
	/** The van with windows all along, for people instead of parcels. */
	crew: {
		kind: 'van',
		body: {
			blind: undefined,
			windows: [1.3, 5.3],
			posts: points('2.2 2.34, 3.55 3.65, 4.55 4.65')
		},
		face: { spokes: 5 }
	}
};

/** The kind whose size and seats a model has. */
export const kindOf = (model: CarKind | More): CarKind =>
	model in MORE ? MORE[model as More].kind : (model as CarKind);

/** All that makes up a car, its own body or the second one of its kind. */
export function made(model: CarKind | More): { body: Body; face: Face } {
	const kind = kindOf(model);
	const twin = MORE[model as More];
	return { body: { ...BODY[kind], ...twin?.body }, face: { ...FACE[kind], ...twin?.face } };
}
