// The first things a city is made of, which everything else stands on: the baked map, cleared where
// a place brings its own, the ground with its grass, and the plain houses. Built in pieces, so that
// a picture which is running already need not stop for them (render/arrival.ts).
import type { Object3D } from 'three';
import type { HeightAt } from '../city/height';
import type { Outline } from '../city/outlines';
import { load } from '../city/pack';
import { atWave, besideWave, clearOfWave, waveLand } from './eisbach/seam';
import { buildBlocks } from './facades/blocks';
import { buildGround } from './ground';
import { southGreen } from './isar/green';
import { southGround } from './isar/lawn/open';
import { greenWith, landWith, sow, walked } from './isar/north/opened';
import { standing } from './isar/north/stand/replaced';
import { kioskOf } from './isar/stand';
import { besidePaths } from './isar/trunks';
import { inLake, plantsElsewhere, seam, seamed } from './lake/seam';
import { atLake, replaced } from './landmarks/replaced';
import { played } from '../games/table-tennis/place/plan';
import { buildMeadow, type Meadow } from './meadow';
import { openPeople } from './people/measured';
import type { Shade } from './meadow/city';
import { bare, type GreenAt } from './meadow/contract';
import { lying } from './meadow/lying';
import { wideGreen } from './meadow/wide';
import type { Baked, Kit } from './parts';
import { bodiesHere } from './places/replaced';
import { trodden } from './places/site';
import { pause } from './render/queue';
import { bareOf, bridged } from './riverside/decks';
import { hillAt } from './riverside/hill';
import { replacedHere } from './riverside/replaced';
import { atStadium, clearOfStadium, stadiumLand } from './stadium/seam';
import { bareAt } from './wiesn/field/plan';
import { atWiesn, clearOfWiesn, wiesnLand } from './wiesn/seam';

const MAP = ['ground', 'buildings', 'props', 'streets'] as const;
/** Addresses of the map's files. */
export type MapFiles = Record<(typeof MAP)[number], string> & {
	lines?: string;
	water?: string;
	/** Where the games lie (munich/modules); without them nobody plays. */
	modules?: Kit['modules'];
};

/** The land everybody stands on: the baked heights, bent wherever a place brings ground of its own. */
export const landOf = (plain: HeightAt, lake: boolean): HeightAt =>
	bridged(walked(stadiumLand(wiesnLand(waveLand(lake ? seamed(plain) : plain)))));

/**
 * Fetches the map, and takes out what the wave and the lake plant themselves. The body all people
 * are made from comes along, because the first of them is dressed as soon as the map is here.
 */
export async function fetchMap(files: MapFiles, lake: boolean): Promise<Baked> {
	const names = [...MAP, ...(['lines', 'water'] as const).filter((name) => files[name])];
	const bodies = openPeople();
	const loaded = await Promise.all(names.map((name) => load(files[name]!)));
	await bodies;
	const baked = Object.fromEntries(names.map((name, i) => [name, loaded[i]])) as Baked;
	baked.ground = southGround(baked.ground);
	const cleared = clearOfStadium(clearOfWiesn(clearOfWave(baked.props.arrays)));
	baked.props.arrays = besidePaths(cleared, baked.streets);
	if (lake) baked.props.arrays = plantsElsewhere(baked.props.arrays);
	return baked;
}

/** Every tree of the map: where it stands, how high it is and how far its crown reaches. */
export function shadesOf({ props }: Baked): Shade[] {
	const { at, trees } = props.arrays as { at: Int32Array; trees: Uint8Array };
	return Array.from({ length: trees.length / 3 }, (_, i) => ({
		x: at[i * 3 + 1]! / 100,
		z: at[i * 3 + 2]! / 100,
		tall: trees[i * 3 + 1]! / 10,
		wide: trees[i * 3 + 2]! / 10
	}));
}

/** The ground, and the grass on it wherever the map says so. */
export function* layGround(
	{ ground, streets }: Baked,
	height: HeightAt,
	shades: Shade[]
): Generator<void, { map: Object3D; meadow: Meadow }> {
	const wide = southGreen(wideGreen(ground.arrays, shades), streets);
	yield;
	const green: GreenAt = greenWith(height, (x, z, out) =>
		(seam.uLakeThere.value && inLake(x, z)) ||
		atWave(x, z) ||
		bareAt(x, z) ||
		trodden(x, z) ||
		played(x, z) ||
		atStadium(x, z)
			? bare(out)
			: wide(x, z, out)
	);
	const land = besideWave(bareOf(height));
	const lies = yield* pause(lying(ground.arrays, land));
	const onHill: HeightAt = (x, z) => (atWiesn(x, z) ? height(x, z) : lies(x, z) + hillAt(x, z));
	const meadow = buildMeadow({ green, height: landWith(height, onHill) });
	yield;
	sow(height, meadow.onGreen);
	yield;
	const { object, material } = yield* pause(buildGround(ground.arrays, land));
	meadow.onGreen(material, 'IS_GREEN ? 1.0 : 0.0');
	return { map: object, meadow };
}

/** The houses without their faces; a place that brings a house itself gets none here. */
export function plainHouses(
	{ buildings, ground }: Baked,
	outlines: Outline[],
	lake: boolean,
	height: HeightAt
): Object3D {
	const gone = replaced(outlines);
	// One list for all who draw houses: the faces of the houses ask replaced() again.
	if (lake) for (const i of atLake(outlines)) gone.add(i);
	for (const theirs of [standing, kioskOf, replacedHere, bodiesHere])
		for (const i of theirs(outlines)) gone.add(i);
	return buildBlocks(buildings.arrays, (i) => gone.has(i), height, ground.arrays);
}
