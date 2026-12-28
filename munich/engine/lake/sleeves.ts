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

/** Sleeves that end where the hands around an oar begin, one after the other, by the cut's name. */
export function* sewing(): Generator<[string, Packed]> {
	for (const cut of CUTS)
		for (const [end, sex] of SEXES) {
			const name = cut + end;
			yield [name, pair(`rowing ${name}`, () => pack(sleevesOf(armsOf(cut, 'closest', sex))))];
		}
}
export const sleeves = (): [string, Packed][] => [...sewing()];
