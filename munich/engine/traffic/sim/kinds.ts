// What drives in Munich, at the size it is built: metres, from the makers' data sheets of common
// models in each class (Golf, A4 Avant, X3, Model 3, Sprinter, Lion's City, Avenio).
const KINDS = ['compact', 'estate', 'suv', 'saloon', 'van', 'bus', 'bike', 'cargo'] as const;
export type Kind = (typeof KINDS)[number];

export type Size = {
	length: number;
	width: number;
	height: number;
	/** From the front bumper to the front axle, and between the axles. */
	nose: number;
	base: number;
	wheel: number;
};

export const SIZE: Record<Kind, Size> = {
	compact: { length: 4.28, width: 1.79, height: 1.47, nose: 0.86, base: 2.63, wheel: 0.32 },
	estate: { length: 4.76, width: 1.85, height: 1.45, nose: 0.88, base: 2.83, wheel: 0.33 },
	suv: { length: 4.72, width: 1.89, height: 1.67, nose: 0.88, base: 2.86, wheel: 0.365 },
	saloon: { length: 4.69, width: 1.85, height: 1.44, nose: 0.84, base: 2.88, wheel: 0.34 },
	van: { length: 5.93, width: 2.02, height: 2.62, nose: 1.0, base: 3.67, wheel: 0.35 },
	bus: { length: 12.18, width: 2.55, height: 3.06, nose: 2.72, base: 5.98, wheel: 0.48 },
	bike: { length: 1.8, width: 0.62, height: 1.78, nose: 0.35, base: 1.08, wheel: 0.35 },
	cargo: { length: 2.55, width: 0.7, height: 1.78, nose: 0.27, base: 1.95, wheel: 0.33 }
};

/** The most bicycles and scooters that stand on the pavements; whoever draws keeps room for them. */
export const STANDS = 900;

/** One section of the tram: the short ones run in fours, 36.9 m in all, some lines in threes. */
export const TRAM = { width: 2.3, height: 3.45, section: 9.2, gauge: 1.435, bogie: 1.85 } as const;
export const tramLength = (sections: number) => sections * TRAM.section;

/** How each kind drives: pull away, brake gently, keep a gap in seconds, share of the limit. */
export type Manner = { pull: number; brake: number; gap: number; pace: number };
export const MANNER: Record<Kind, Manner> = {
	compact: { pull: 1.8, brake: 2.2, gap: 1.2, pace: 1 },
	estate: { pull: 1.9, brake: 2.2, gap: 1.2, pace: 1 },
	suv: { pull: 1.8, brake: 2.2, gap: 1.2, pace: 1 },
	saloon: { pull: 2.1, brake: 2.2, gap: 1.2, pace: 1 },
	van: { pull: 1.4, brake: 2, gap: 1.4, pace: 0.95 },
	bus: { pull: 1, brake: 1.4, gap: 1.6, pace: 0.9 },
	bike: { pull: 0.9, brake: 2, gap: 0.8, pace: 1 },
	cargo: { pull: 0.7, brake: 1.8, gap: 0.8, pace: 0.85 }
};
/** A cyclist's own speed, whatever the street allows. */
export const CYCLING = 5.2;

/** Repeatable chance: the same numbers always give the same share between 0 and 1. */
export function chance(a: number, b: number, c = 0): number {
	let h = (a * 374761393 + b * 668265263 + c * 2147483647 + 1013904223) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** The mix on the road, in shares of a hundred; bicycles come on top. */
const MIX: [Kind, number][] = [
	['compact', 24],
	['estate', 26],
	['suv', 23],
	['saloon', 14],
	['van', 13]
];
export function carKind(id: number): Kind {
	let left = chance(id, 11) * 100;
	for (const [kind, share] of MIX) if ((left -= share) < 0) return kind;
	return 'estate';
}
