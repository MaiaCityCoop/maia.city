// The city as `City.open` puts it together, without a browser: the same land, the same houses, the
// same trees and the same street furniture, for the checks beside this file to measure.
import { readFileSync } from 'node:fs';
import { heightField, type HeightAt, type HeightMeta } from '../../city/height';
import { readOutlines, Walls } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import { clearOfWave, waveLand } from '../../engine/eisbach/seam';
import { readHouses } from '../../engine/facades/houses';
import { plantsElsewhere, seamed } from '../../engine/lake/seam';
import { atLake, replaced } from '../../engine/landmarks/replaced';
import { openWalk, walked } from '../../engine/isar/north/opened';
import { standing } from '../../engine/isar/north/stand/replaced';
import { kioskOf } from '../../engine/isar/stand';
import { shadesOf } from '../../engine/opening';
import type { Baked } from '../../engine/parts';
import { bodiesHere } from '../../engine/places/replaced';
import { bareOf, bridged } from '../../engine/riverside/decks';
import { replacedHere } from '../../engine/riverside/replaced';
import { asset } from '../read';

/** Makes something once, when it is first asked for. */
export const once = <T>(make: () => T): (() => T) => {
	let made: { value: T } | null = null;
	return () => (made ??= { value: make() }).value;
};

export const baked = once((): Baked => {
	const [ground, buildings, props, streets] = ['ground', 'buildings', 'props', 'streets'].map((n) =>
		asset<unknown>(n)
	) as [Baked['ground'], Baked['ground'], Baked['ground'], Baked['ground']];
	props.arrays = plantsElsewhere(clearOfWave(props.arrays));
	const [lines, water] = ['lines', 'water'].map((n) => asset<unknown>(n)) as [
		Baked['lines'],
		Baked['water']
	];
	return { ground, buildings, props, streets, lines, water };
});

export const outlines = once(() => readOutlines(baked().buildings.arrays));
export const walls = once(() => new Walls(outlines()));

/** The height of the city with bridges, hill and the walk along the river: what one stands on. */
export const stood = once((): HeightAt => {
	const { meta, arrays } = asset<HeightMeta>('terrain');
	const plain = heightField(meta, arrays.cm as Int16Array);
	const height = bridged(walked(waveLand(seamed(plain))));
	const steps = openWalk(height, baked(), outlines(), shadesOf(baked()));
	while (!steps.next().done);
	return height;
});
/** The land under it, on which houses stand. */
export const land = once((): HeightAt => bareOf(stood()));

const city = once(() =>
	['city.ts', 'opening.ts']
		.map((name) => readFileSync(new URL(`../../engine/${name}`, import.meta.url), 'utf8'))
		.join('\n')
		.replace(/^import .*$/gm, '')
);
/** Whether the city asks something when it puts itself together; what nobody asks is not joined. */
export const joined = (name: string): boolean => new RegExp(`\\b${name}\\b`).test(city());

const OTHERS = { standing, kioskOf, replacedHere, bodiesHere };

/** The plain bodies a model stands in for: all of them, or only those the city leaves out. */
const bodies = (all: boolean) => {
	const [list, out] = [outlines(), new Set(replaced(outlines()))];
	for (const i of atLake(list)) out.add(i);
	for (const [name, theirs] of Object.entries(OTHERS))
		if (all || joined(name)) for (const i of theirs(list)) out.add(i);
	return out;
};
export const modelled = once(() => bodies(true));
export const gone = once(() => bodies(false));
/** The height the parts of the city are told; it should be the one people stand on. */
export const told = once((): HeightAt => (joined('bridged') ? stood() : land()));
export const allHouses = once(() => readHouses(baked().buildings.arrays));
/** The houses that are drawn as plain bodies with faces. */
export const houses = once(() => allHouses().filter((h) => !gone().has(h.i)));

export type Numbers = Record<string, ArrayLike<number>>;
export const numbers = (arrays: Arrays): Numbers => arrays as unknown as Numbers;
