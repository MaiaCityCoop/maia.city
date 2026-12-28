// What a cut may cost, and how it is spent: on the closed skins of hair, the volume on the scalp and
// what hangs from it, and on the cards that lie on them. Cards are for near by. From some metres on
// they would be patches and tufts, so there the closed skins are all of it, but for curls.
import type { Fine } from '../models/paint';
import type { Cut } from './hair-cuts';
import type { Net } from './hair-volume';

export type Grade = Net & {
	most: number;
	/** Corners along a card. */
	steps: number;
	/** Whether there are cards at all. */
	cards: boolean;
};
type Spent = Omit<Grade, 'most' | 'steps'>;

const NEAR = { fills: 0, waves: 0, cards: true } as const;
const OFF = { fills: 1, waves: 1, cards: false } as const;
const NETS: Record<'short' | 'long' | 'tied' | 'curls', readonly [Spent, Spent, Spent]> = {
	short: [
		{ ...NEAR, sides: 28, rows: 9 },
		{ ...OFF, sides: 24, rows: 8 },
		{ ...OFF, sides: 9, rows: 3, waves: 0 }
	],
	// Of long hair little of the volume is seen: a sheet hangs over it.
	long: [
		{ ...NEAR, sides: 24, rows: 7 },
		{ ...OFF, sides: 16, rows: 5, waves: 0.4 },
		{ ...OFF, sides: 7, rows: 3, waves: 0 }
	],
	tied: [
		{ ...NEAR, sides: 28, rows: 9 },
		{ ...OFF, sides: 18, rows: 6, waves: 0.6 },
		{ ...OFF, sides: 9, rows: 3, waves: 0 }
	],
	curls: [
		{ ...NEAR, sides: 28, rows: 9 },
		{ fills: 0.55, waves: 0, cards: true, sides: 16, rows: 5 },
		{ ...OFF, sides: 9, rows: 3, waves: 0 }
	]
};
const kindOf = (cut: Cut) => (cut.to ? 'long' : cut.tie ? 'tied' : cut.rings ? 'curls' : 'short');

/** For how it looks nearer than 4.2 m, to 11 m and to 24 m. */
export function gradeFor(cut: Cut, fine: Fine): Grade {
	const hangs = !!cut.to || !!cut.tie;
	const [near, some, far] = NETS[kindOf(cut)];
	// Men with short hair may wear a beard, glasses and a backpack as well.
	if (fine === 'closest') return { ...near, most: hangs ? 2464 : 2208, steps: cut.steps };
	if (fine) return { ...some, most: 448, steps: 2 };
	// What hangs or is tied has more of an outline than a head cut short.
	return { ...far, most: hangs ? 96 : 64, steps: 2 };
}
