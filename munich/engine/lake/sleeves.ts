// The sleeves of whoever rows, apart from the chest they go into, because they are sewn beside the
// page (engine/maker.ts), where nothing is drawn.
import { type Packed, pack } from '../people/library';
import { made } from '../people/made';
import { armsOf } from '../people/models/body';
import { once } from '../people/shelved';
import { sleevesOf } from '../play/boats/crew/fists';

const CUTS = ['long', 'thick', 'short'] as const;
const SEXES = [
	['', 'man'],
	['-w', 'woman']
] as const;

/** One pair, the same whenever the lake is built again. */
const pair = (name: string, make: () => Packed) => once(name, () => made(name, make));

/** Sleeves that end where the hands around an oar begin, by the cut's name. */
export const sleeves = (): [string, Packed][] =>
	CUTS.flatMap((cut) =>
		SEXES.map(([end, sex]): [string, Packed] => [
			cut + end,
			pair(`rowing ${cut + end}`, () => pack(sleevesOf(armsOf(cut, 'closest', sex))))
		])
	);
