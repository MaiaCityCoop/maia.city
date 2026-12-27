// The town as the engine puts it together before it draws a house: the land with every place that
// bends it, the houses with the ways through them, and who takes the place of which house.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type HeightAt, heightField, type HeightMeta } from '../../city/height';
import { type Outline, readOutlines } from '../../city/outlines';
import { unpack } from '../../city/pack';
import { settled } from '../../engine/facades/blocks';
import { type House, readHouses } from '../../engine/facades/houses';
import { atLake } from '../../engine/landmarks/replaced';
import { landOf, makeRoom, openNorth, shadesOf } from '../../engine/opening';
import type { Baked, Kit } from '../../engine/parts';
import { LAKE, TAKES } from '../../engine/pocket';

const ASSETS = new URL('../../assets/', import.meta.url).pathname;
function read<M>(name: string) {
	const plain = gunzipSync(readFileSync(`${ASSETS}${name}.bin`));
	return unpack<M>(new Uint8Array(plain).buffer);
}

export type Town = {
	arrays: Baked['buildings']['arrays'];
	houses: House[];
	outlines: Outline[];
	height: HeightAt;
	/** By house: one bit for each of `takers` that brings something in its place. */
	taken: Uint16Array;
	takers: string[];
};

export function readTown(): Town {
	const names = ['ground', 'buildings', 'props', 'streets', 'lines', 'water'] as const;
	const baked = Object.fromEntries(names.map((name) => [name, read(name)])) as unknown as Baked;
	const terrain = read<HeightMeta>('terrain');
	const height = landOf(heightField(terrain.meta, terrain.arrays.cm as Int16Array), true);
	makeRoom(baked, true);
	const { arrays } = baked.buildings;
	const outlines = readOutlines(arrays);
	const taken = new Uint16Array(arrays.info!.length / 6);
	const theirs = { ...TAKES, [LAKE.name]: atLake };
	Object.values(theirs).forEach((list, k) => {
		for (const i of list(outlines)) taken[i]! |= 1 << k;
	});
	const steps = openNorth({ height, baked } as Kit, outlines, shadesOf(baked));
	while (!steps.next().done);
	const houses = settled(readHouses(arrays), arrays, height, baked.ground.arrays);
	return { arrays, houses, outlines, height, taken, takers: Object.keys(theirs) };
}
