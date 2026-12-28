// Every model people are put together from, by name. Making them takes about a second of work, so
// each is made once, however many wardrobes are opened: the city, the lake and the beer garden.
import { armsOf, type Cut, type Fine, type Legwear, legsOf, trunkOf } from './models/body';
import { type Packed, pack } from './library';
import { made } from './made';
import * as carry from './models/carry';
import { glasses } from './models/glasses';
import { FACE_COUNT, FACES, type Hair, hairOf, headOf } from './models/head';
import {
	BEARD_PIECES,
	bodyShown,
	EXTRA,
	HAT_STYLES,
	measuredBeard,
	measuredHair
} from './measured';
import { smallBeard, smallGlasses } from './measured/small';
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

const once = (name: string, make: (key: Fine) => Shape) => {
	const kept = new Map<Fine, Packed>();
	return (key: Fine = true): Packed => {
		if (!kept.has(key))
			kept.set(
				key,
				made(`${name} ${key}`, () => pack(make(key)))
			);
		return kept.get(key)!;
	};
};
const list: Model[] = [];
const add = (name: string, make: (fine: Fine) => Shape, small?: () => Shape, closest = true) =>
	list.push({
		name,
		make: once(name, make),
		...(small && { small: once(`small ${name}`, small) }),
		closest
	});

const stylesFor = (h: Hair): readonly string[] =>
	h === 'short' || h === 'long' || h === 'bun' ? stylesOf(h) : [];
/** The lowest point of a model as the plain grade has it, and how far it stands out behind. */
function reachOf(name: string): [low: number, back: number] {
	const { data } = list.find((model) => model.name === name)!.make(false);
	let [low, back] = [2, 0];
	for (let i = 0; i < data.length; i += 8)
		if (data[i + 1]) {
			low = Math.min(low, data[i + 1]!);
			back = Math.max(back, data[i + 2]!);
		}
	return [low, back];
}
/** From far away hair and tops end as low as those of the grade before. */
const addHair = (name: string, kind: Hair, make: (fine: Fine) => Shape, style = '') =>
	add(name, make, () => smallHair(kind, style, ...reachOf(name)));

for (const [end, sex] of [
	['', 'man'],
	['-w', 'woman']
] as const) {
	for (const cut of ['jacket', 'shirt', 'coat', 'dress', 'puffer'] as Cut[])
		add(
			cut + end,
			(f) => trunkOf(cut, f, sex),
			() => smallTrunk(cut, sex, reachOf(cut + end)[0])
		);
	for (const wear of ['trousers', 'shorts', 'tights', 'bare'] as Legwear[])
		add(
			wear + end,
			(f) => legsOf(wear, f, sex),
			() => smallLegs(wear, sex)
		);
	for (const cut of ['long', 'thick', 'short'] as const)
		add(
			cut + end,
			(f) => armsOf(cut, f, sex),
			() => smallArms(cut)
		);
}
// What only women wear here.
add(
	'midi',
	(f) => trunkOf('midi', f, 'woman'),
	() => smallTrunk('midi', 'woman', reachOf('midi')[0])
);
for (const wear of ['skirt', 'cropped'] as const)
	add(
		wear,
		(f) => legsOf(wear, f, 'woman'),
		() => smallLegs(wear, 'woman')
	);
add(
	'none',
	(f) => armsOf('none', f, 'woman'),
	() => smallArms('none')
);
add('head', headOf, smallHead);
for (let i = 1; i < (bodyShown() === 'measured' ? FACE_COUNT : FACES.length); i++)
	add(`head-${i}`, (f) => headOf(f, i), smallHead);
for (const h of ['short', 'long', 'bun', 'fringe', 'beanie', 'cap', 'hood', 'sunhat'] as Hair[]) {
	addHair(`hair-${h}`, h, (f) => hairOf(h, f), stylesFor(h)[0]);
	const hats = bodyShown() === 'measured' ? (HAT_STYLES as Record<string, number>)[h] : 0;
	const more = h === 'short' || h === 'long' || h === 'bun' ? stylesOf(h).length : (hats ?? 0);
	for (let i = 1; i < more; i++)
		addHair(`hair-${h}-${i}`, h, (f) => hairOf(h, f, i), stylesFor(h)[i]);
}
// Cuts only the measured heads wear come after those of models/styles.ts.
if (bodyShown() === 'measured')
	for (const [kind, names] of Object.entries(EXTRA))
		names.forEach((name, i) => {
			const h = kind as 'short' | 'long';
			addHair(`hair-${h}-${stylesOf(h).length + i}`, h, (f) => measuredHair(name, f), name);
		});
if (bodyShown() === 'measured')
	for (const { name, face, kind } of BEARD_PIECES)
		add(
			name,
			(f) => measuredBeard(face, kind, f),
			() => smallBeard(kind)
		);
for (const [name, dark] of [
	['glasses', false],
	['sunglasses', true]
] as const)
	add(
		name,
		(f) => glasses(dark, f),
		bodyShown() === 'measured' ? () => smallGlasses(dark) : undefined
	);
for (const [name, make] of Object.entries(carry))
	if (name === 'backpack') add(name, carry.backpack);
	else if (name === 'satchel') add(name, carry.satchel);
	else add(name, (f) => make(f !== false), undefined, false);
// Straps lie on what is under them.
for (const [sex, end] of [
	['man', ''],
	['woman', '-w']
] as const)
	for (const under of ['light', 'over', 'padded'] as const) {
		const own = (under === 'light' ? '' : `-${under}`) + end;
		if (!own) continue;
		add(`backpack${own}`, (f) => carry.backpack(f, { sex, under }));
		add(`satchel${own}`, (f) => carry.satchel(f, { sex, under }));
	}
for (const name of ['shade', 'shade-skirt'])
	add(name, () => shade(name !== 'shade'), undefined, false);

// Shirts with a collar or worn in the trousers, and trousers that are cut close or wide: who wears
// which is decided in wardrobe.ts, so nobody else needs to know of them.
for (const [end, sex] of [
	['', 'man'],
	['-w', 'woman']
] as const) {
	for (const worn of ['collar', 'tucked'] as const)
		add(
			`shirt-${worn}${end}`,
			(f) => trunkOf('shirt', f, sex, worn),
			() => smallTrunk('shirt', sex, reachOf(`shirt-${worn}${end}`)[0])
		);
	for (const fit of ['slim', 'wide'] as const)
		add(
			`trousers-${fit}${end}`,
			(f) => legsOf('trousers', f, sex, fit),
			() => smallLegs('trousers', sex)
		);
}

// Only the measured body wears these; on the grown one everybody has the plain cut instead.
if (bodyShown() === 'measured')
	for (const [end, sex] of [
		['', 'man'],
		['-w', 'woman']
	] as const)
		for (const [cut, worn] of [
			['shirt', 'knit'],
			['shirt', 'hood'],
			['jacket', 'lapel'],
			['jacket', 'hood'],
			['coat', 'hood']
		] as const)
			add(
				`${cut}-${worn}${end}`,
				(f) => trunkOf(cut, f, sex, worn),
				() => smallTrunk(cut, sex, reachOf(`${cut}-${worn}${end}`)[0])
			);

export const MODELS: readonly Model[] = list;
