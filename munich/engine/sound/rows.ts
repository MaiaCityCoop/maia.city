// The city's sounds as rows of numbers. Loudness is what a level meter shows one metre away, in
// decibels; most of it is known from traffic and room acoustics handbooks, `guessed` marks the rest.

/** What can be heard, by its number in the list that goes to the sound thread. */
export const KINDS = [
	...['step', 'case', 'tram', 'car', 'bus', 'bike', 'train'],
	...['lap', 'oar', 'wood', 'fall', 'fountain', 'murmur', 'table'],
	...['sparrow', 'swift', 'goose', 'duck', 'pigeon', 'dog', 'thunder', 'drip', 'bell'],
	'blackbird'
] as const;
export type Heard =
	| ('step' | 'case' | 'tram' | 'car' | 'bus' | 'bike' | 'train')
	| ('lap' | 'oar' | 'wood' | 'fall' | 'fountain' | 'murmur' | 'table')
	| ('sparrow' | 'swift' | 'goose' | 'duck' | 'pigeon' | 'dog' | 'thunder' | 'drip' | 'bell')
	| 'blackbird';

/** Grounds one walks and rolls on. */
export const GROUNDS = ['stone', 'setts', 'asphalt', 'gravel', 'snow', 'grass', 'wood'] as const;
export type Under = (typeof GROUNDS)[number];
export const SHOES = ['leather', 'rubber', 'heel', 'boot'] as const;
export type Shoe = (typeof SHOES)[number];

export const ROWS = {
	/**
	 * Metres between joints, how far they are from even, how deep, and the grain between them; then
	 * how much quieter than on setts a case rolls there, measured with the gate's meter.
	 */
	ground: {
		stone: { joint: 0.52, uneven: 0.08, deep: 0.62, grain: 0.35, roll: -9.6 },
		setts: { joint: 0.105, uneven: 0.22, deep: 0.8, grain: 0.7, roll: 0 },
		asphalt: { joint: 5.5, uneven: 0.8, deep: 0.35, grain: 0.6, roll: -7 },
		gravel: { joint: 0.045, uneven: 0.9, deep: 0.13, grain: 1.1, roll: -2.3 },
		snow: { joint: 0.3, uneven: 0.9, deep: 0.08, grain: 0.3, roll: -13.6 },
		grass: { joint: 0.2, uneven: 0.9, deep: 0.08, grain: 0.35, roll: -12 },
		wood: { joint: 0.14, uneven: 0.05, deep: 0.9, grain: 0.4, roll: -1 }
	},
	/** How hard the heel is, how much weight one hears, how the sole slaps and scuffs. */
	shoe: {
		leather: { hard: 1, weight: 0.8, sole: 0.55, pitch: 1 },
		rubber: { hard: 0.14, weight: 0.9, sole: 0.75, pitch: 0.7 },
		heel: { hard: 1.2, weight: 0.35, sole: 0.22, pitch: 1.45 },
		boot: { hard: 0.5, weight: 1.35, sole: 0.8, pitch: 0.75 }
	},
	/**
	 * Decibels (A) one metre away, averaged while it goes on: leather soles on stone at a brisk
	 * walk, the case on setts, vehicles at 30 km/h, trains at 54, ten people, eight tables.
	 */
	level: {
		...{ step: 46, case: 74, tram: 89, car: 80, bus: 86, bike: 52, train: 95 },
		...{ lap: 46, oar: 54, wood: 50, fall: 88, fountain: 76, murmur: 63, table: 62 },
		...{ sparrow: 62, swift: 76, goose: 80, duck: 72, pigeon: 56, dog: 84, thunder: 94 },
		...{ drip: 44, bell: 108, blackbird: 72 }
	} as Record<Heard, number>,
	/** What brings each generator to that loudness; measured with the meter in the gate. */
	trim: {
		...{ step: 30, case: 17, tram: 7, car: 9, bus: 8, bike: 8, train: 0 },
		...{ lap: 40, oar: 29, wood: 44, fall: 5, fountain: 1, murmur: 20, table: 27 },
		...{ sparrow: 23, swift: 18, goose: 18, duck: 20, pigeon: 24, dog: 20, thunder: 12 },
		...{ drip: 27, bell: 4, blackbird: 22 }
	} as Record<Heard, number>
};
export type Rows = typeof ROWS;
