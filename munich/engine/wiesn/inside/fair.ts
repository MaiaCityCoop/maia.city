// The rides of the field measured against the real ones, and a free place for the one that
// everybody looks for and nobody has built yet. All places are the field's own metres.
import type { Ride, RideName } from '../site';

/** What a ride is: metres high, people at a time, the fastest it goes, seconds of one ride. */
export type Measures = { high: number; people: number; kmh: number; lasts: number; what: string };

/** What stands in rides/, as built, beside the real one where a source tells it. */
export const RIDDEN: Readonly<Record<RideName, { ours: Measures; real: Partial<Measures> }>> = {
	wheel: {
		ours: {
			high: 50,
			people: 160,
			kmh: 5,
			lasts: 338,
			what: '40 round cabins, ten stops and then once round without one'
		},
		real: { high: 50, people: 400, what: '40 gondolas for ten' }
	},
	coaster: {
		ours: {
			high: 30.3,
			people: 40,
			kmh: 83,
			lasts: 49,
			what: '3 loops, 482 m, 2 trains of 5 cars, up to 4.4 g'
		},
		real: { high: 32.5, people: 28, kmh: 90, what: '5 loops, 1,214 to 1,250 m, up to 5.2 g' }
	},
	drop: {
		ours: { high: 48, people: 16, kmh: 85, lasts: 46, what: 'a ring of seats, 28 m of free fall' },
		real: { high: 80, what: 'the tall ones of today' }
	},
	chains: {
		ours: {
			high: 6.8,
			people: 48,
			kmh: 39,
			lasts: 110,
			what: '48 seats on chains of 5.2 m, twelve turns'
		},
		real: { what: 'the old one is from 1919' }
	},
	boats: {
		ours: { high: 3.9, people: 14, kmh: 24, lasts: 92, what: '7 boats, two people drive each' },
		real: {}
	},
	slide: {
		ours: {
			high: 15,
			people: 4,
			kmh: 24,
			lasts: 52,
			what: 'a belt, stairs inside, a chute of 2.4 rounds on a mat'
		},
		real: { kmh: 10.6, what: 'an 8 m belt carries one up, at 10.6 km/h; the slide is 39 m' }
	},
	cars: {
		ours: { high: 5, people: 22, kmh: 13, lasts: 139, what: '11 cars on 39 by 27 m' },
		real: {}
	},
	mouse: {
		ours: {
			high: 15.2,
			people: 15,
			kmh: 32,
			lasts: 77,
			what: 'the flume: 214 m, 5 logs for three'
		},
		real: {}
	},
	disc: {
		ours: {
			high: 1.4,
			people: 14,
			kmh: 4,
			lasts: 86,
			what: 'a disc of polished wood, 5 m across, 23 turns a minute'
		},
		real: { what: 'the old one is from 1910' }
	},
	crinoline: {
		ours: {
			high: 3.1,
			people: 68,
			kmh: 17,
			lasts: 99,
			what: '16 gondolas on a ring of 14 m that sways as it turns'
		},
		real: { what: 'the old one is from 1924, 16 m across' }
	},
	ghosts: {
		ours: {
			high: 5.2,
			people: 10,
			kmh: 10,
			lasts: 87,
			what: '5 cars for two on a rail through two dark floors'
		},
		real: { what: 'the first here ran in 1931' }
	}
};

export type NewName = 'fleas';
export type Wanted = Omit<Ride, 'name'> & { name: NewName; sign: string; measures: Measures };
/** What is missing. Every place lies east of the show street and looks at it; booths make room by
 * themselves as soon as a row stands in RIDES. */
export const WANTED: readonly Wanted[] = [
	{
		...{ name: 'fleas', a: 173, b: -231.5, half: [5, 4.5], sign: 'Flohtheater' },
		measures: {
			...{ high: 4.5, people: 30, kmh: 0, lasts: 420 },
			what: 'a booth with thirty seats before a stage as large as a table'
		}
	}
];
