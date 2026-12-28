// The first things a city is made of, which everything else stands on: the baked map, cleared where
// a place brings its own, the ground with its grass, and the plain houses. Built in pieces, so that
// a picture which is running already need not stop for them (render/arrival.ts).
import type { Object3D } from 'three';
import { cleared, clearedBeds } from '../city/clear';
import type { HeightAt, HeightMeta } from '../city/height';
import type { Outline } from '../city/outlines';
import { type Arrays, load } from '../city/pack';
import type { Layer } from '../film/types';
import { makeAside } from './aside';
import { apart, atWave, besideWave, clearOfWave, waveLand } from './eisbach/seam';
import { buildBlocks } from './facades/blocks';
import { layPieces } from './ground';
import { underWalk } from './isar/floor';
import { southGreen } from './isar/green';
import { southGround } from './isar/lawn/open';
import { stuffOf } from './isar/north/furniture';
import { greenWith, landWith, openWalk, sow, unwalked, walked, walkOf } from './isar/north/opened';
import { standing } from './isar/north/stand/replaced';
import { kioskOf } from './isar/stand';
import { besidePaths } from './isar/trunks';
import { lakeAt } from './lake/place';
import { inLake, plantsElsewhere, seam, seamed } from './lake/seam';
import { atLake, replaced } from './landmarks/replaced';
import { played } from '../games/table-tennis/place/plan';
import { buildMeadow, type Meadow } from './meadow';
import { openPeople } from './people/measured';
import type { Shade } from './meadow/city';
import { bare, type GreenAt } from './meadow/contract';
import { lying } from './meadow/lying';
import { wideGreen } from './meadow/wide';
import type { Part, Turn } from './part';
import type { Baked, Kit } from './parts';
import { bodiesHere } from './places/replaced';
import { trodden } from './places/site';
import { staying } from './pocket';
import { settle } from './render/once';
import { pause } from './render/queue';
import { bareOf, bridged } from './riverside/decks';
import { hillAt } from './riverside/hill';
import { replacedHere } from './riverside/replaced';
import type { Addresses } from './rooms/shelf';
import { flat, type Rung, type Small, tooFar, unseen, WET } from './small';
import type { PartName } from './solid/register';
import type { TileFiles } from './stream/houses';
import { keepWhole } from './whole';
import { atStadium, clearOfStadium, stadiumLand } from './stadium/seam';
import { bareAt } from './wiesn/field/plan';
import type { Guest } from './water';
import { beyond, cutWater } from './water/near';
import { atWiesn, clearOfWiesn, wiesnLand } from './wiesn/seam';

const MAP = ['ground', 'buildings', 'props', 'streets'] as const;
/** Addresses of the map's files. */
export type MapFiles = Record<(typeof MAP)[number], string> & {
	lines?: string;
	water?: string;
	/** Where the games lie (munich/modules); without them nobody plays. */
	modules?: Kit['modules'];
};
export type Files = MapFiles & {
	terrain: string;
	/** The Kleinhesseloher See; the city stands without it too, and without rivers and streams. */
	lake?: string;
	/** Addresses of the kept versions' map data, by name. */
	kept?: Record<string, string>;
	/** Addresses of the rooms' files; each is fetched when one comes near its door. */
	rooms?: Addresses;
	/** The stations under the ring and, by the name of each floor, the files of their light. */
	under?: string;
	stations?: Addresses;
	/** Layers nobody will look at in this city; their parts are not even built. */
	unseen?: readonly Layer[];
	/** For a machine with little memory: the same city out of smaller pictures (render/carry.ts). */
	light?: boolean;
	/** And only what is near the place it opens at (pocket.ts); left out, the whole city. */
	rung?: Rung;
	/** The houses tile by tile (stream/houses). A small city that has them shows all of Munich's, those
	 * around the eye as fine as ever; without them only those near the place it opened at. */
	tiles?: TileFiles;
	/** The ground as a small picture, for whoever looks on before the map is there (stream/early). */
	early?: string;
};

/** The baked heights as they lie in their file. */
export async function readHeights(file: string): Promise<{ meta: HeightMeta; cm: Int16Array }> {
	const { meta, arrays } = await load<HeightMeta>(file);
	return { meta, cm: arrays.cm as Int16Array };
}

/** The baked heights, bent wherever a place brings ground of its own, without the bridges over it. */
export const bentLand = (plain: HeightAt, lake: boolean): HeightAt =>
	walked(stadiumLand(wiesnLand(waveLand(lake ? seamed(plain) : plain))));
/** The land everybody stands on. */
export const landOf = (plain: HeightAt, lake: boolean): HeightAt => bridged(bentLand(plain, lake));

/**
 * Fetches the map. The body all people are made from comes along, because the first of them is
 * dressed as soon as the map is here, and their models are made meanwhile (parts.ts, dressed); the
 * smallest city has neither them nor trams. `by` fetches.
 */
export async function readMap(files: MapFiles, rung?: Rung, by = load): Promise<Baked> {
	const small = rung === 'bare';
	const more = (small ? ['water'] : ['lines', 'water']) as ('lines' | 'water')[];
	const names = [...MAP, ...more.filter((name) => files[name])];
	const bodies = small ? undefined : openPeople(makeAside);
	const loaded = await Promise.all(names.map((name) => by(files[name]!)));
	await bodies;
	return Object.fromEntries(names.map((name, i) => [name, loaded[i]])) as Baked;
}

/** Who plants its own place, and what of the map's plants it leaves there. */
const PLANTS: Partial<Record<PartName, (arrays: Arrays) => Arrays>> = {
	'Eisbach wave': clearOfWave,
	Theresienwiese: clearOfWiesn,
	'Stadium on Grünwalder Straße': clearOfStadium
};
/** Takes out of the map what the places in this city plant themselves; those that `comes` and goes too,
 * for nobody can plant a tree anew under somebody's eyes. */
export function makeRoom(
	baked: Baked,
	lake: boolean,
	left?: ReadonlySet<PartName>,
	comes?: ReadonlySet<PartName>
): void {
	baked.ground = southGround(baked.ground);
	let { arrays } = baked.props;
	for (const [name, clear] of Object.entries(PLANTS) as [PartName, typeof clearOfWave][])
		if (!left?.has(name) || comes?.has(name)) arrays = clear(arrays);
	arrays = besidePaths(arrays, baked.streets);
	baked.props.arrays = lake || comes?.has('lake and Seehaus') ? plantsElsewhere(arrays) : arrays;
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

/** The map of the whole city, ready to be built on. */
export async function fetchMap(files: MapFiles, lake: boolean): Promise<Baked> {
	const baked = await readMap(files);
	makeRoom(baked, lake);
	return baked;
}

/** The roofs of all houses, corner by corner: two thirds of what the map knows of a house. */
const ROOFS = ['roofXZ', 'roofIndex', 'roofY', 'roofAt'] as const;

/** Lets go of what nobody asks the map for once the city stands. `tiled`: its ground comes and goes, and
 * the walk along the Isar gets its own out of the tiles. */
export function forget({ baked, height, left, small, comes }: Kit, tiled = false): void {
	const north: PartName = 'Isar walk, north';
	if (tiled && left?.has(north) && !comes?.has(north)) unwalked(height);
	delete baked.ground.arrays.field; // It lies on the card, and every lawn has read it.
	// Every roof is built by now. A computer reads them once more when somebody enters a yard.
	if (small) for (const key of ROOFS) delete baked.buildings.arrays[key];
	// These wait until somebody comes near, and then ask for the ground's own corners.
	const waits: PartName[] = ['viaduct at Candidplatz', 'gateways and yards'];
	const south = !tiled && !!comes?.has('Isar walk, south');
	if (!tiled) waits.push('Isar walk, south');
	if (!left || !waits.every((name) => left.has(name))) return;
	baked.ground.arrays = south ? underWalk(baked.ground.arrays) : {};
}

/** The walk along the Isar in the north: its land is there for everybody, and where the walk itself is
 * built, what stands on it is solid before anybody comes near. */
export function* openNorth(
	{ height, baked, left, small }: Kit,
	houses: readonly Outline[],
	trees: Shade[]
): Generator<void, void> {
	yield* openWalk(height, baked, houses, trees);
	yield;
	const walk = walkOf(height);
	if (walk && !left?.has('Isar walk, north')) yield* stuffOf(walk, baked);
	if (!small) return;
	// The land has asked the whole river and every trunk; a small city draws only what is near.
	if (baked.water) cutWater(baked.water, small, WET[small.rung]);
	keepWhole(baked);
	baked.props.arrays = clearedBeds(cleared(baked.props.arrays, tooFar(small)), tooFar(small));
}

/** Grass wherever the ground says so (`wide`), but not where a place brings a floor of its own; `lies`
 * is the height of the ground as it is drawn. */
export function* sowMeadow(
	height: HeightAt,
	wide: GreenAt,
	lies: HeightAt
): Generator<void, Meadow> {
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
	const onHill: HeightAt = (x, z) => (atWiesn(x, z) ? height(x, z) : lies(x, z) + hillAt(x, z));
	const meadow = buildMeadow({ green, height: landWith(height, onHill) });
	yield;
	sow(height, meadow.onGreen);
	yield;
	return meadow;
}

/** The land the ground is laid on. */
export const landUnder = (height: HeightAt): HeightAt => besideWave(bareOf(height));

/** The ground, and the grass on it wherever the map says so. */
export function* layGround(
	{ ground, streets }: Baked,
	height: HeightAt,
	shades: Shade[],
	small?: Small
): Generator<void, { map: Object3D; meadow: Meadow }> {
	const wide = southGreen(wideGreen(ground.arrays, shades), streets);
	yield;
	const land = landUnder(height);
	const lies = yield* pause(lying(ground.arrays, land));
	const meadow = yield* sowMeadow(height, wide, lies);
	const { object, material } = yield* layPieces(ground.arrays, land, flat(small));
	meadow.onGreen(material, 'IS_GREEN ? 1.0 : 0.0');
	return { map: object, meadow };
}

/** The numbers of the houses that something else stands in the place of. */
export function goneFrom(
	outlines: Outline[],
	lake: boolean,
	left?: ReadonlySet<PartName>
): Set<number> {
	const gone = replaced(outlines);
	// One list for all who draw houses: the faces of the houses ask replaced() again.
	if (lake) for (const i of atLake(outlines)) gone.add(i);
	for (const theirs of [standing, kioskOf, replacedHere, bodiesHere])
		for (const i of theirs(outlines)) gone.add(i);
	if (left) for (const i of staying(outlines, left)) gone.delete(i);
	return gone;
}

/** The houses without their faces; a place that brings a house itself gets none here. */
export function plainHouses(
	{ baked: { buildings, ground }, height, left, small }: Kit,
	outlines: Outline[],
	lake: boolean
): Object3D {
	const gone = goneFrom(outlines, lake, left);
	const isGone = (i: number) => gone.has(i);
	return buildBlocks(buildings.arrays, isGone, height, ground.arrays, unseen(small));
}

/** The houses as a part of a city that has all of them at once. */
export async function housesFor(
	kit: Kit,
	outlines: Outline[],
	lake: boolean,
	turn: Turn
): Promise<Part> {
	const object = await turn(function* () {
		return yield* pause(plainHouses(kit, outlines, lake));
	});
	settle(object);
	return { layer: 'blocks', object, update: () => {}, dispose: () => {} };
}

/** Who answers for water of their own, so that to swim or row nobody has to know whose it is. */
export const guestsOf = (lake: boolean, { left, small, comes }: Kit): Guest[] => [
	...(small ? [beyond(small, WET[small.rung])] : []),
	...(left?.has('Eisbach wave') && !comes?.has('Eisbach wave') ? [] : [apart]),
	...(lake ? [{ holds: inLake, waterAt: lakeAt }] : [])
];
