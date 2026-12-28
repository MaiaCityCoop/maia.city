// Cuts the rivers, streams and lakes of the whole city into the tiles a small machine streams
// (munich/assets/tiles/water).
//
//   bun munich/bake/tiles/water/index.ts
import type { Box } from '../../../city/geo';
import { boxOf, type TileId, tileAt } from '../../../city/tile';
import { type Arrays, pack, unpack } from '../../../city/pack';
import { type TileNote, weightOf } from '../../../engine/stream/contract';
import { shoreNow } from '../../../engine/isar/shore';
import { QUARTER } from '../../../engine/stream/ground/data';
import { readWater, type WaterTileMeta, WORDS } from '../../../engine/stream/water/data';
import { type Said, toldOf, wallSheet } from '../../../engine/stream/water/pour';
import { told } from '../../../engine/stream/water/things';
import { wound } from '../../../engine/stream/wire';
import { TILE, type WaterMeta } from '../../../engine/water/file';
import { gnawedOf } from '../../../engine/water/patches';
import { Sheet } from '../../../engine/water/sheet';
import { lyingOn } from '../../../engine/water/stones';
import type { Thing } from '../../../engine/water/strewn';
import { type Whole, wholeCity } from '../ground/city';
import { written } from '../ground/write';
import { earlyOf } from './early';
import { homesOf, squaresOf } from './squares';
import { streetsOf, trodden } from './streets';
import { type Walls, wallTiles } from './walls';

export const WATER = new URL('../../../assets/tiles/water/', import.meta.url).pathname;
export type WaterFile = { arrays: Arrays; meta: WaterTileMeta };

export const wholeWater = ({ baked, height }: Pick<Whole, 'baked' | 'height'>): Sheet =>
	new Sheet(baked.water!.meta as WaterMeta, baked.water!.arrays, height);

const NONE: Walls = { from: [0, 0, 0], always: 0, words: [], up: [], index: [] };

/** What a tile holds on the card when it is drawn, but for the pictures of its squares: for those there
 * is room from the beginning (basin.ts). And the lists the page asks when it is told. */
function noteOf(id: TileId, { arrays, meta }: WaterFile): TileNote {
	const tile = readWater(unpack<WaterTileMeta>(pack(arrays, meta).buffer as ArrayBuffer));
	const layers = Object.values(toldOf(tile).layers).reduce((sum, it) => sum + it.byteLength, 0);
	const walls = wallSheet(tile).reduce((sum, sheet) => sum + weightOf(sheet), 0);
	const drawn = { card: walls, page: tile.things.byteLength };
	return { id, box: meta.box, bytes: { drawn, told: { card: 0, page: layers } } };
}

export function bakeWater(
	whole: Whole = wholeCity()
): Map<string, { arrays: Arrays; meta: object }> {
	const sheet = wholeWater(whole);
	const [squares, walls, gnawed] = [homesOf(sheet), wallTiles(sheet), gnawedOf(sheet)];
	const street = streetsOf(whole.baked.ground.arrays, sheet);
	const things = new Map<TileId, Thing[]>();
	for (const it of lyingOn(sheet, () => true)) {
		const id = tileAt(it.x, it.z, QUARTER);
		things.set(id, [...(things.get(id) ?? []), it]);
	}
	const out = new Map<string, WaterFile>();
	for (const id of [...new Set([...squares.keys(), ...walls.keys(), ...things.keys()])].sort()) {
		const slots = squares.get(id) ?? [];
		const { from, always, words, up, index } = walls.get(id) ?? NONE;
		out.set(id, {
			arrays: {
				...squaresOf(sheet, slots, gnawed),
				...{
					wall: wound(words, WORDS),
					wallUp: Uint8Array.from(up, (v) => v + 128),
					wallIndex: wound(index)
				},
				things: told(things.get(id) ?? []),
				street: trodden(street, sheet, slots, whole.height)
			},
			meta: { box: boxAround(id, sheet, slots), from, always }
		});
	}
	const tiles = [...out].map(([id, file]) => noteOf(id, file));
	const said: Said = { frame: sheet.meta, tiles };
	const { ringSizes, ringPoints } = sheet.arrays as Record<string, Int32Array>;
	const { right: rimRight, left: rimLeft } = shoreNow()!.rims;
	const { places, told: early } = earlyOf(sheet, whole.height);
	const once = {
		...{ ringSizes: ringSizes!, ringPoints: wound(ringPoints!, 2), rimRight, rimLeft },
		...{ places: wound(places, 2), told: early }
	};
	return new Map<string, { arrays: Arrays; meta: object }>([
		['far', { arrays: once, meta: said }],
		...out
	]);
}

/** The box of a tile's squares, and not of the tile: a pond in its far corner is far away. */
function boxAround(id: TileId, sheet: Sheet, slots: readonly number[]): Box {
	if (!slots.length) return boxOf(id);
	const [xs, zs] = [0, 1].map((k) => slots.map((slot) => sheet.corner(slot)[k]!)) as [
		number[],
		number[]
	];
	return {
		minX: Math.min(...xs),
		minZ: Math.min(...zs),
		maxX: Math.max(...xs) + TILE,
		maxZ: Math.max(...zs) + TILE
	};
}

if (import.meta.main) console.log(written(WATER, bakeWater()));
