// The crowns of all that is planted, as bodies for whoever flies.
import { Aloft, type Crown } from '../mould/aloft';
import type { Indoors } from '../move/space';
import { HABIT, type Species } from './species';
import type { Standing } from './stand';

type Grown = Pick<Standing, 'x' | 'y' | 'z' | 'tall' | 'wide'>;

export function crownOf(kind: Species, { x, y, z, tall, wide }: Grown): Crown {
	const { clear, outline } = HABIT[kind];
	return { x, z, low: y + tall * clear, high: y + tall, wide: wide / 2, outline };
}

/** `kinds` tells the species of a model by its number. */
export const crownsOf = (
	trees: readonly Standing[],
	kinds: (model: number) => Species | undefined
): Aloft => new Aloft(trees.map((t) => crownOf(kinds(t.model) ?? 'lime', t)));

/** What the plants bring along for whoever moves: nothing for feet and wheels, and nothing at all
 * before the first drone asks. */
export function overhead(make: () => Aloft): Indoors {
	let made: Aloft | undefined;
	return { floor: () => null, free: () => null, aloft: () => (made ??= make()) };
}
