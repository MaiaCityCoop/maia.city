// Cuts the ground of the whole city, its lawns and its field into the tiles a small machine streams
// (munich/assets/tiles/ground), and paints the one ground that is seen from afar.
//
//   bun munich/bake/tiles/ground/index.ts
import { type Arrays, pack, unpack } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { type TileNote, weightOf } from '../../../engine/stream/contract';
import { type GroundMeta, readGround, WHOLE } from '../../../engine/stream/ground/data';
import { layGround } from '../../../engine/stream/ground/lay';
import type { FarMeta } from '../../../engine/stream/ground/paver';
import { Homes, type Lot, type Lots, lotsOf } from './cells';
import { type Whole, wholeCity } from './city';
import { farGround } from './far';
import { fields } from './field';
import { gaps, patches } from './lawns';
import { liftFile } from './lift';
import { tileFile } from './tile';
import { written } from './write';

export const GROUND = new URL('../../../assets/tiles/ground/', import.meta.url).pathname;
export type GroundFile = { arrays: Arrays; meta: GroundMeta };
type Files = Map<string, { arrays: Arrays; meta: object }>;

/** What a tile will weigh: its sheet on the card, and the lists the page keeps beside it. */
export function noteOf(id: TileId, kind: string, { arrays, meta }: GroundFile): TileNote {
	const tile = readGround(unpack<GroundMeta>(pack(arrays, meta).buffer as ArrayBuffer));
	const laid = layGround(tile);
	const page = [tile.lawnAt, tile.lawn, tile.gapAt, tile.gap, tile.field].reduce(
		(sum, list) => sum + (list?.byteLength ?? 0),
		0
	);
	return { id, box: meta.box, bytes: { [kind]: { card: laid ? weightOf(laid.sheet) : 0, page } } };
}

/** The plain ground by whole tiles, each quarter in one stretch of it. */
export function wholes(plain: Lots): Map<TileId, (readonly [TileId, Lot])[]> {
	const out = new Map<TileId, (readonly [TileId, Lot])[]>();
	for (const it of [...plain].sort(([a], [b]) => (a < b ? -1 : 1))) {
		const id = it[0].slice(0, WHOLE);
		out.set(id, [...(out.get(id) ?? []), it]);
	}
	return out;
}

export function bakeGround({ baked, land, walk }: Whole = wholeCity()): Files {
	const map = baked.ground.arrays;
	const homes = new Homes(map);
	const { fine, plain } = lotsOf(map, homes);
	const field = fields(map.field as Uint8Array);
	const [grass, gap] = [patches(map, homes), gaps(map, land, homes)];
	const out: Files = new Map();
	const tiles: TileNote[] = [];
	const add = (id: TileId, kind: string, file: GroundFile) => {
		out.set(id, file);
		tiles.push(noteOf(id, kind, file));
	};
	for (const [id, quarters] of wholes(plain)) {
		const { arrays, meta } = tileFile(map, land, quarters);
		add(id, 'plain', { arrays: { ...arrays, ...grass.get(id), ...gap.get(id) }, meta });
	}
	for (const id of [...new Set([...fine.keys(), ...field.keys()])].sort()) {
		const { arrays, meta } = tileFile(map, land, [[id, fine.get(id) ?? { pieces: [], steps: [] }]]);
		const own = field.get(id);
		add(id, 'fine', {
			arrays: { ...arrays, ...(own && { field: own.field }) },
			meta: own ? { ...meta, field: own.rect } : meta
		});
	}
	const { arrays, order } = farGround(map, map.field as Uint8Array, land, homes);
	const meta: FarMeta = { order, tiles };
	return new Map([['far', { arrays, meta }], ['land', liftFile(walk)], ...out]);
}

if (import.meta.main) console.log(written(GROUND, bakeGround()));
