// Somebody out of the crowd: the seed gives height, breadth, skin, hair, clothes and what they
// carry; the row says what they are doing.
import type { Season } from '../../film/types';
import { type Kind, type Person, someone } from '../../engine/people/crowd';
import { HOLDS } from '../../engine/people/motion/clips';
import { STANCES } from '../../engine/people/motion/stances';
import { type Look, lookOf } from '../../engine/people/wardrobe';
import type { Family } from '../families';
import { ask } from './alone';
import { people as crowd } from './folk';

export type Someone = {
	kind: string;
	doing: string;
	/** Arms that do something of their own. */
	arms: string;
	/** Height of the seat they sit on, in metres. */
	seat: number;
	/** 0 dry, 1 a downpour: from here on the seed decides who opens an umbrella. */
	rain: number;
};

/** The person's row, and their look with the arms the row asks for. */
export function guest(
	row: Someone,
	seed: number,
	x = 0,
	z = 0,
	heading = Math.PI,
	level = 0
): Person {
	const { kind, doing, arms, seat } = row;
	const seated = doing === 'sit' || doing === 'dine';
	return someone(seed, {
		...{ kind: kind as Kind, doing, arms: arms === 'none' ? '' : arms, seated },
		...{ x, z, y: level + (seated ? seat : 0), heading, rank: 0 }
	});
}
/** The seeds of the crowd are far apart; those of a menu are 1, 2, 3. */
export const far = (seed: number) => seed * 7919;

const row = (more: Partial<Someone>): Someone => ({
	...{ kind: 'adult', doing: 'stand', arms: 'none', seat: 0, rain: 0 },
	...more
});

export const persons: Family<Someone> = {
	name: 'people.person',
	version: 1,
	about: {
		family: 'people',
		grown: 'all',
		from: 'a skeleton of 17 bones, a stride and five stances (engine/people/motion/), height, breadth, age, skin and hair by the seed (engine/people/wardrobe.ts)',
		lacks:
			'the proportions of the body and the tones of skin and hair are constants there; faces are painted by the shader and have no expression'
	},
	says: 'In: what somebody does and holds. Out: one row in the crowd’s table, drawn as a body near the eye. The seed makes the person; the season of the picture dresses them.',
	own: {
		adult: row({}),
		child: row({ kind: 'child' }),
		talking: row({ doing: 'talk' }),
		phoning: row({ arms: 'phone' }),
		pram: row({ kind: 'pram', arms: 'push' }),
		wheelchair: row({ kind: 'wheelchair', arms: 'wheels' }),
		umbrella: row({ rain: 1 })
	},
	limits: {
		kind: { words: ['adult', 'child', 'pram', 'wheelchair'] },
		doing: { words: STANCES.map((s) => s.name) },
		arms: { words: ['none', ...HOLDS.map((h) => h.name)] },
		seat: [0, 1],
		rain: [0, 1]
	},
	most: { calls: 2, triangles: 20_000, mb: 2 },
	cost: (thing, key) => ask(persons.show!(thing, 1, key)),
	show(thing, seed) {
		const person = guest(thing, far(seed));
		const looks = (season: Season): Look[] => [
			// Whoever stands under an umbrella here has one with them.
			{ ...lookOf(person, season), ...(thing.rain > 0 && { umbrella: 0 }) }
		];
		return crowd([person], looks, thing.rain);
	}
};
