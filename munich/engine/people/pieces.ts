// Every model people are put together from, by name. Making them takes about a second of work, so
// each is made once, however many wardrobes are opened: the city, the lake and the beer garden.
import { armsOf, type Cut, type Fine, type Legwear, legsOf, trunkOf } from './models/body';
import { type Packed, pack } from './library';
import * as carry from './models/carry';
import { glasses } from './models/glasses';
import { FACES, type Hair, hairOf, headOf } from './models/head';
import { shade } from './models/shade';
import type { Shape } from './models/shape';
import { smallArms, smallHair, smallHead, smallLegs, smallTrunk } from './models/small';
import { stylesOf } from './models/styles';

export type Model = {
	name: string;
	make: (fine: Fine) => Packed;
	/** For whoever is more than a street's width away. */
	small?: () => Packed;
	/** Whether there is a model of its own for whoever stands right before one. */
	closest?: boolean;
};

const once = (make: (key: Fine) => Shape) => {
	const kept = new Map<Fine, Packed>();
	return (key: Fine = true): Packed => {
		if (!kept.has(key)) kept.set(key, pack(make(key)));
		return kept.get(key)!;
	};
};
const list: Model[] = [];
const add = (name: string, make: (fine: Fine) => Shape, small?: () => Shape, closest = true) =>
	list.push({
		name,
		make: once(make),
		...(small && { small: once(small) }),
		closest
	});

for (const [end, sex] of [
	['', 'man'],
	['-w', 'woman']
] as const) {
	for (const cut of ['jacket', 'shirt', 'coat', 'dress', 'puffer'] as Cut[])
		add(
			cut + end,
			(f) => trunkOf(cut, f, sex),
			() => smallTrunk(cut)
		);
	for (const wear of ['trousers', 'shorts', 'tights', 'bare'] as Legwear[])
		add(
			wear + end,
			(f) => legsOf(wear, f, sex),
			() => smallLegs(wear)
		);
	for (const cut of ['long', 'thick', 'short'] as const)
		add(
			cut + end,
			(f) => armsOf(cut, f, sex),
			() => smallArms(cut)
		);
}
add('head', headOf, smallHead);
FACES.forEach((_, i) => i && add(`head-${i}`, (f) => headOf(f, i), smallHead));
for (const h of ['short', 'long', 'bun', 'fringe', 'beanie', 'cap', 'hood', 'sunhat'] as Hair[]) {
	add(
		`hair-${h}`,
		(f) => hairOf(h, f),
		() => smallHair(h)
	);
	const more = h === 'short' || h === 'long' || h === 'bun' ? stylesOf(h).length : 0;
	for (let i = 1; i < more; i++)
		add(
			`hair-${h}-${i}`,
			(f) => hairOf(h, f, i),
			() => smallHair(h)
		);
}
add('glasses', (f) => glasses(false, f), undefined);
add('sunglasses', (f) => glasses(true, f), undefined);
for (const [name, make] of Object.entries(carry))
	add(name, (f) => make(f !== false), undefined, false);
// Straps lie on what is under them.
for (const name of ['backpack', 'satchel'] as const)
	add(`${name}-w`, (f) => carry[name](f !== false, 'woman'), undefined, false);
for (const name of ['shade', 'shade-skirt'])
	add(name, () => shade(name !== 'shade'), undefined, false);

export const MODELS: readonly Model[] = list;
