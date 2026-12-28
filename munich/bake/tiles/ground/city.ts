// The city as the engine has it in the moment in which it lays its ground: the map with everything
// taken out that places bring themselves, and the land with every place that bends it.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type HeightAt, heightField, type HeightMeta } from '../../../city/height';
import { readOutlines } from '../../../city/outlines';
import { unpack } from '../../../city/pack';
import { besideWave } from '../../../engine/eisbach/seam';
import { type Walk, walkOf } from '../../../engine/isar/north/opened';
import type { Shade } from '../../../engine/meadow/city';
import { landOf, makeRoom, openNorth, shadesOf } from '../../../engine/opening';
import type { Baked, Kit } from '../../../engine/parts';
import { bareOf } from '../../../engine/riverside/decks';

const ASSETS = new URL('../../../assets/', import.meta.url).pathname;
export function read<M>(name: string) {
	const plain = gunzipSync(readFileSync(`${ASSETS}${name}.bin`));
	return unpack<M>(new Uint8Array(plain).buffer);
}

export type Whole = {
	baked: Baked;
	/** The map's own heights, thirty-two metres apart, before any place has bent them. */
	plain: HeightAt;
	/** What everybody stands on, bridges and all; and what the ground is laid on. */
	height: HeightAt;
	land: HeightAt;
	walk: Walk;
	shades: Shade[];
};

/** `lake`: with its own bed and shore, as the houses in tiles stand beside it too. */
export function wholeCity(): Whole {
	const names = ['ground', 'buildings', 'props', 'streets', 'lines', 'water'] as const;
	const baked = Object.fromEntries(names.map((name) => [name, read(name)])) as unknown as Baked;
	const terrain = read<HeightMeta>('terrain');
	const plain = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
	const height = landOf(plain, true);
	makeRoom(baked, true);
	const outlines = readOutlines(baked.buildings.arrays);
	const shades = shadesOf(baked);
	const steps = openNorth({ height, baked } as Kit, outlines, shades);
	while (!steps.next().done);
	return { baked, plain, height, land: besideWave(bareOf(height)), walk: walkOf(height)!, shades };
}
