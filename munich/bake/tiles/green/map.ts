// What grows in the city, as the whole city plants it: the baked map after every place has cleared
// what it plants itself, with the trees beside the paths by the river and the woods of the walk.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type HeightAt, heightField, type HeightMeta } from '../../../city/height';
import { type Outline, readOutlines } from '../../../city/outlines';
import { type Arrays, unpack } from '../../../city/pack';
import { clearOfWave } from '../../../engine/eisbach/seam';
import { plantsElsewhere } from '../../../engine/lake/seam';
import { landOf, makeRoom, openNorth, shadesOf } from '../../../engine/opening';
import type { Baked, Kit } from '../../../engine/parts';
import { LAKE } from '../../../engine/pocket';
import type { PartName } from '../../../engine/solid/register';
import { clearOfStadium } from '../../../engine/stadium/seam';
import { clearOfWiesn } from '../../../engine/wiesn/seam';

const ASSETS = new URL('../../../assets/', import.meta.url).pathname;
function read<M>(name: string) {
	const plain = gunzipSync(readFileSync(`${ASSETS}${name}.bin`));
	return unpack<M>(new Uint8Array(plain).buffer);
}

/** The places that plant themselves what stands on them, and what of the map they leave. */
export const CLEARS: Partial<Record<PartName, (arrays: Arrays) => Arrays>> = {
	'Eisbach wave': clearOfWave,
	Theresienwiese: clearOfWiesn,
	'Stadium on Grünwalder Straße': clearOfStadium,
	[LAKE.name]: plantsElsewhere
};

export type Green = {
	/** The map as it was before anybody cleared anything. */
	raw: Arrays;
	/** All that the parts of the city are built from, cleared and planted. */
	baked: Baked;
	height: HeightAt;
	outlines: Outline[];
};

/** The city with all its places, or without those that are `left` out. */
export function readGreen(left: ReadonlySet<PartName> = new Set()): Green {
	const names = ['ground', 'buildings', 'props', 'streets', 'lines', 'water'] as const;
	const baked = Object.fromEntries(names.map((name) => [name, read(name)])) as unknown as Baked;
	const terrain = read<HeightMeta>('terrain');
	const height = landOf(heightField(terrain.meta, terrain.arrays.cm as Int16Array), true);
	const raw = baked.props.arrays;
	makeRoom(baked, !left.has(LAKE.name), left);
	const outlines = readOutlines(baked.buildings.arrays);
	const steps = openNorth({ height, baked, left } as Kit, outlines, shadesOf(baked));
	while (!steps.next().done);
	return { raw, baked, height, outlines };
}
