// Lays the ground beside the page: fetches a tile, reads it, and hands over plain arrays. It lives in
// the worker of all parts that stream; where none may run it does the same on the page.
import { type Arrays, load } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import type { Sheet, TileNote } from '../contract';
import { asMap } from './again';
import { type GroundMeta, type GroundTile, QUARTER, readGround } from './data';
import { type FarGround, layFar, levelsOf } from './far';
import { layGround, type Stretch } from './lay';
import type { Cut } from './rolling';
import { unwound } from '../wire';

export type GroundKind = 'plain' | 'fine';
export type FarMeta = { order: TileId[]; tiles: TileNote[] };
/** Where the files lie: 'far' and every tile by its name. */
export type Addresses = Readonly<Record<string, string>>;
/** What the page gets of one tile: a sheet for the card, and what somebody asks for all the time. */
export type Laid = {
	sheets: Sheet[];
	/** Where its corners are counted from, and which triangles belong to which quarter. */
	from: GroundMeta['from'];
	stretches: Stretch[];
	quarters: TileId[];
	lawns?: { at: Uint16Array; bits: Uint8Array };
	gaps?: { at: Uint16Array; mm: Int16Array };
	field?: Cut;
};
export type Opened = FarMeta & { sheet: Sheet; kinds: Uint8Array[]; field: Uint8Array };

export function opened({ arrays, meta }: { arrays: Arrays; meta: FarMeta }): Opened {
	const heights = (name: 'high' | 'deep') => unwound(arrays[name] as Uint8Array, Uint16Array);
	const { lean, tile, kinds, field } = arrays as FarGround & Arrays;
	const sheet = layFar({ high: heights('high'), deep: heights('deep'), lean, tile });
	return { ...meta, sheet, kinds: levelsOf(kinds), field };
}

export function laidOf(tile: GroundTile): Laid {
	const { meta, lawnAt, lawn, gapAt, gap, field } = tile;
	const own = layGround(tile);
	return {
		sheets: own ? [own.sheet] : [],
		from: meta.from,
		stretches: own?.stretches ?? [],
		quarters: meta.quarters.map(({ id }) => id),
		...(lawnAt?.length && { lawns: { at: lawnAt, bits: lawn! } }),
		...(gapAt?.length && { gaps: { at: gapAt, mm: gap! } }),
		...(field && { field: { rect: meta.field!, field } })
	};
}

export class Paver {
	private files: Addresses = {};

	async open(files: Addresses): Promise<Opened> {
		this.files = files;
		return opened(await load<FarMeta>(files.far!));
	}

	/** One tile, laid. Its name says which kind it is: a quarter is fine, a whole one plain. */
	async build(id: TileId): Promise<Laid> {
		return laidOf(readGround(await load<GroundMeta>(this.files[id]!)));
	}

	/** The map itself for some tiles, for a place that is built on it. */
	async map(ids: readonly TileId[]): Promise<Arrays> {
		const read = async (id: TileId) => {
			const tile = readGround(await load<GroundMeta>(this.files[id]!));
			return { tile, fine: id.length === QUARTER };
		};
		return asMap(await Promise.all(ids.map(read)));
	}
}
