// What people wear, as a row: cut, legs, sleeves, hair or hat, eight colours, and what they carry.
import type { Season } from '../../film/types';
import { type Look, lookOf } from '../../engine/people/wardrobe';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { ask, listOf, read, written } from './alone';
import { people } from './folk';
import { far, guest, type Someone } from './people';

const CUTS = ['shirt', 'dress', 'midi', 'jacket', 'coat', 'puffer'] as const;
const LEGS = ['trousers', 'cropped', 'shorts', 'skirt', 'tights', 'bare'] as const;
const SLEEVES = ['short', 'long', 'thick', 'none'] as const;
const HAIR = ['short', 'long', 'bun', 'fringe', 'beanie', 'cap', 'hood', 'sunhat'] as const;
const CARRIES = ['backpack', 'satchel', 'shopping', 'suitcase', 'phone', 'camera'] as const;

export type Outfit = {
	cut: string;
	legs: string;
	sleeves: string;
	hair: string;
	/** Top, trousers, shoes, shirt under the jacket, bag, and one bright thing. */
	colours: string[];
	carries: string[];
};
const STANDS: Someone = { kind: 'adult', doing: 'stand', arms: 'none', seat: 0, rain: 0 };

const outfitOf = ({ pieces, colours }: Look): Outfit => {
	const one = (list: readonly string[]) => list.find((name) => pieces.includes(name))!;
	return {
		cut: one(CUTS),
		legs: one(LEGS),
		sleeves: one(SLEEVES),
		hair: HAIR.find((name) => pieces.includes(`hair-${name}`))!,
		colours: colours.slice(2).map(written),
		carries: CARRIES.filter((name) => pieces.includes(name))
	};
};

/** One outfit of each cut, as the first in the crowd wears it: found by looking, not chosen. */
function found(): Record<string, Outfit> {
	const out: Record<string, Outfit> = {};
	for (const season of ['summer', 'autumn', 'winter'] as Season[])
		for (let seed = 1; seed < 120; seed++) {
			const outfit = outfitOf(lookOf(guest(STANDS, far(seed)), season));
			out[outfit.cut] ??= outfit;
		}
	return out;
}

const limits: Limits = {
	cut: { words: CUTS },
	legs: { words: LEGS },
	sleeves: { words: SLEEVES },
	hair: { words: HAIR },
	colours: listOf('colour', 6),
	carries: listOf({ words: CARRIES }, 0, 3)
};

export const clothes: Family<Outfit> = {
	name: 'people.outfit',
	version: 1,
	about: {
		family: 'clothes',
		grown: 'all',
		from: 'cut, legs, sleeves, hair or hat, six colours and bags; the season and the seed choose them for everybody in the crowd (engine/people/wardrobe.ts)',
		lacks:
			'cuts are functions in engine/people/models/body.ts with their measures inside; creases lie where a limb bends (engine/people/look/creases.ts), seams and stripes are drawn by the shader; there is no cloth that moves by itself'
	},
	says: 'In: words and colours. Out: pieces of the wardrobe on one body. The seed brings another person into the same clothes. lookOf() does not ask for a plug yet.',
	own: found(),
	limits,
	most: { calls: 2, triangles: 20_000, mb: 2 },
	cost: (thing, key) => ask(clothes.show!(thing, 1, key)),
	show(outfit, seed) {
		const person = guest(STANDS, far(seed));
		const long = ['dress', 'midi', 'coat'].includes(outfit.cut) || outfit.legs === 'skirt';
		const looks = (season: Season): Look[] => {
			const { scale, girth, head, colours } = lookOf(person, season);
			return [
				{
					...{ scale, girth, head },
					colours: [...colours.slice(0, 2), ...outfit.colours.map(read)],
					pieces: [
						...[outfit.cut, outfit.legs, outfit.sleeves, 'head', `hair-${outfit.hair}`],
						...outfit.carries
					],
					...{ umbrella: 9, right: -1, left: -1, picture: '' },
					shade: long ? 'shade-skirt' : 'shade'
				}
			];
		};
		return people([person], looks);
	}
};
