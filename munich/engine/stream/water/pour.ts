// Makes the rivers of a tile ready beside the page: the two pictures of every square as the card
// wants them, what the page is asked about the water all the time, and the walls as one sheet. It
// lives in the worker of all parts that stream, so no page and no three.js in here.
import type { Box } from '../../../city/geo';
import { type Arrays, load } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { apart } from '../../eisbach/seam';
import { Folded } from '../../folded';
import { away } from '../../isar/course';
import { turfOf } from '../../water/bank';
import { CELLS, type LayerName, TILE, type WaterMeta } from '../../water/file';
import type { Sheet, TileNote } from '../contract';
import { unwound } from '../wire';
import {
	ALONG,
	DOTS,
	GRAIN,
	readWater,
	SIDE,
	STEPS,
	toHalf,
	UP,
	type WaterTile,
	type WaterTileMeta,
	WORDS
} from './data';
import type { Early } from './early';

export type Addresses = Readonly<Record<string, string>>;
/** What every layer of a square is kept in, square after square. */
export type Layers = Record<LayerName, Int16Array | Uint8Array | Int8Array>;
/** What is drawn of a tile: its walls, the pictures of its squares, and what lies on its gravel. */
export type Drawn = {
	sheets: Sheet[];
	from: WaterTileMeta['from'];
	/** Numbers of the walls' index that count where the Eisbach wave draws its own water. */
	always: number;
	at: Uint16Array;
	base: Float32Array;
	gnawed: Uint8Array;
	/** Four bytes and four halves of a float a dot, square after square. */
	flow: Uint8Array;
	bed: Uint16Array;
	things: Float32Array;
};
/** What is asked about its water all the time by whoever is near. */
export type Told = { at: Uint16Array; base: Float32Array; layers: Layers };
/** What the one file says that is there from the beginning: the frame, and what each tile weighs. */
export type Said = { frame: WaterMeta; tiles: TileNote[] };
export type Opened = Said & {
	/** The outlines of all water. */
	rings: Arrays;
	/** How far from its middle the shores of the Isar lie along the southern walk (isar/shore). */
	rims: { right: Float32Array; left: Float32Array };
	early: Early;
};
/** The water beside the southern walk: only what is asked by whoever builds there, and folded. */
export type Along = {
	at: Uint16Array;
	base: Float32Array;
	layers: Record<'level' | 'bed' | 'edge' | 'bank' | 'swing', Folded>;
};

/** Where a square of the frame begins, and where somebody else draws the water. */
export type Site = {
	corner(at: number): readonly [x: number, z: number];
	veiled(x: number, z: number): boolean;
	/** The box of a lake that brings its own water and its own banks. */
	lake?: Box;
};
const within = ({ minX, minZ, maxX, maxZ }: Box, x: number, z: number) =>
	x > minX && x < maxX && z > minZ && z < maxZ;

/** The walls without those of that lake, triangle by triangle. */
function without(
	{ walls, meta: { always, from } }: WaterTile,
	lake?: Box
): { walls: WaterTile['walls']; always: number } {
	if (!lake) return { walls, always };
	const { words, index } = walls;
	const own: number[] = [];
	let left = 0;
	for (let i = 0; i < index.length; i += 3) {
		const three = [0, 1, 2].map((k) => index[i + k]!);
		const [x, z] = [0, 2].map(
			(k) => from[k]! + (three.reduce((sum, at) => sum + words[at * WORDS + k]!, 0) * GRAIN) / 3
		);
		if (within(lake, x!, z!)) continue;
		own.push(...three);
		if (i < always) left += 3;
	}
	if (own.length === index.length) return { walls, always };
	const kind = index.constructor as Uint32ArrayConstructor;
	return { walls: { ...walls, index: own.length ? kind.from(own) : new kind(0) }, always: left };
}

/** The pictures; where `veiled` says so somebody else draws the water, and the card sees land. */
export function painted(tile: WaterTile, { corner, veiled }: Site): Pick<Drawn, 'flow' | 'bed'> {
	const { at, fine, bank, swing } = tile;
	const many = at.length * DOTS;
	const flow = new Uint8Array(many * 4);
	const bed = new Uint16Array(many * 4);
	for (let k = 0; k < 4; k++)
		for (let i = 0; i < many; i++) flow[i * 4 + k] = tile.flow[k * many + i]!;
	at.forEach((t, s) => {
		const [x, z] = corner(t);
		for (let d = 0; d < DOTS; d++) {
			const i = s * DOTS + d;
			const own = swing[i]! / STEPS.swing;
			const edge = fine.edge[i]! / STEPS.edge + turfOf(bank[i]! / STEPS.bank, own);
			const away = veiled(x + (d % SIDE) - 0.5, z + Math.floor(d / SIDE) - 0.5);
			bed[i * 4] = toHalf(fine.level[i]! / STEPS.level);
			bed[i * 4 + 1] = toHalf(fine.bed[i]! / STEPS.bed);
			bed[i * 4 + 2] = toHalf(away ? -12 : edge);
			bed[i * 4 + 3] = toHalf(own);
		}
	});
	return { flow, bed };
}

/** The cells of the squares themselves, without those of their neighbours. */
function inner<T extends Int16Array | Uint8Array | Int8Array>(all: T, squares: number): T {
	const out = new (all.constructor as new (n: number) => T)(squares * CELLS);
	for (let s = 0; s < squares; s++)
		for (let r = 0; r < TILE; r++) {
			const from = s * DOTS + (r + 1) * SIDE + 1;
			out.set(all.subarray(from, from + TILE), s * CELLS + r * TILE);
		}
	return out;
}

export function layersOf({ at, fine, flow, bank, swing, street }: WaterTile): Layers {
	const many = at.length;
	const own = <T extends Int16Array | Uint8Array>(all: T) => inner(all, many);
	const plane = (k: number) => flow.subarray(k * many * DOTS, (k + 1) * many * DOTS);
	// A speed of nothing is 128 in the picture.
	const run = (k: number) => Int8Array.from(own(plane(k)), (v) => v - 128);
	// Only whoever strews stones and grass asks for the stone, and it leaves dressed stone alone.
	const stony = own(plane(3));
	for (const cell of street) stony[cell] = 255;
	return {
		...{ level: own(fine.level), bed: own(fine.bed), edge: own(fine.edge) },
		...{ flowX: run(0), flowZ: run(1), rough: own(plane(2)), stony },
		...{ bank: own(bank), swing: own(swing) }
	};
}

/** Twenty-four bytes a corner: where it lies in steps of a tile (the ball around all of them, too),
 * its side's way, and what the stone's shader asks: how far along the wall and how high over the
 * water. */
export function wallSheet({ walls: { words, up, index } }: WaterTile): Sheet[] {
	const many = words.length / WORDS;
	if (!index.length) return [];
	const position = new Int16Array(many * 4);
	const stone = new Float32Array(many * 3);
	const normal = new Int8Array(many * 4);
	const [low, high] = [
		[Infinity, Infinity, Infinity],
		[-Infinity, -Infinity, -Infinity]
	];
	for (let i = 0; i < many; i++) {
		for (let k = 0; k < 3; k++) {
			const v = (position[i * 4 + k] = words[i * WORDS + k]!);
			low[k] = Math.min(low[k]!, v);
			high[k] = Math.max(high[k]!, v);
			normal[i * 4 + k] = up[i * 3 + k]!;
		}
		const [along, over, top, kind] = [3, 4, 5, 6].map((k) => words[i * WORDS + k]!) as [
			number,
			number,
			number,
			number
		];
		stone.set([along / ALONG, over / UP, top / UP + kind * 100], i * 3);
	}
	const middle = low.map((v, k) => (v + high[k]!) / 2) as [number, number, number];
	return [
		{
			rows: [
				{ name: 'position', array: position, size: 4 },
				{ name: 'normal', array: normal, size: 4, unit: true },
				{ name: 'aStone', array: stone, size: 3 }
			],
			index: many < 65536 ? Uint16Array.from(index) : index,
			ball: [...middle, Math.hypot(...high.map((v, k) => v - middle[k]!))]
		}
	];
}

export function drawnOf(tile: WaterTile, site: Site): Drawn {
	const { meta, at, base, gnawed, things } = tile;
	const { walls, always } = without(tile, site.lake);
	return {
		...{ sheets: wallSheet({ ...tile, walls }), from: meta.from, always },
		...{ at, base, gnawed, things, ...painted(tile, site) }
	};
}
export const toldOf = (tile: WaterTile): Told => ({
	...{ at: tile.at, base: tile.base, layers: layersOf(tile) }
});

const KNOWN = ['level', 'bed', 'edge', 'bank', 'swing'] as const;
export function alongOf(tiles: readonly Told[], near: (at: number) => boolean): Along {
	const own = tiles.flatMap((tile) =>
		[...tile.at.keys()].filter((k) => near(tile.at[k]!)).map((k) => ({ tile, k }))
	);
	const layer = (name: (typeof KNOWN)[number]) => {
		const Kind = (name === 'bank' || name === 'swing' ? Uint8Array : Int16Array) as new (
			n: number
		) => Int16Array;
		const out = new Kind(own.length * CELLS);
		own.forEach(({ tile, k }, i) => {
			out.set(tile.layers[name].subarray(k * CELLS, (k + 1) * CELLS), i * CELLS);
		});
		return new Folded(out);
	};
	return {
		at: Uint16Array.from(own, ({ tile, k }) => tile.at[k]!),
		base: Float32Array.from(own, ({ tile, k }) => tile.base[k]!),
		layers: Object.fromEntries(KNOWN.map((name) => [name, layer(name)])) as Along['layers']
	};
}

export const openedOf = ({ meta, arrays }: { meta: Said; arrays: Arrays }): Opened => ({
	...{ frame: meta.frame, tiles: meta.tiles },
	rings: {
		ringSizes: arrays.ringSizes!,
		ringPoints: unwound(arrays.ringPoints as Uint8Array, Int32Array, 2)
	},
	rims: { right: arrays.rimRight as Float32Array, left: arrays.rimLeft as Float32Array },
	early: {
		places: unwound(arrays.places as Uint8Array, Int32Array, 2),
		told: arrays.told as Int16Array
	}
});

export const cornerIn =
	({ minX, minZ, wide }: WaterMeta) =>
	(t: number): readonly [number, number] => [
		minX + (t % wide) * TILE,
		minZ + Math.floor(t / wide) * TILE
	];

export class Pourer {
	private files: Addresses = {};
	private site?: Site;

	/** `wave`: the Eisbach wave stands and draws its own water; so does a lake in its box. */
	async open(files: Addresses, wave: boolean, lake?: Box): Promise<Opened> {
		this.files = files;
		const { meta, arrays } = await load<Said>(files.far!);
		const veiled: Site['veiled'] = (x, z) =>
			(wave && apart.holds(x, z)) || (!!lake && within(lake, x, z));
		this.site = { corner: cornerIn(meta.frame), veiled, lake };
		return openedOf({ meta, arrays });
	}

	private async read(id: TileId): Promise<WaterTile> {
		return readWater(await load<WaterTileMeta>(this.files[id]!));
	}
	async drawn(id: TileId): Promise<Drawn> {
		return drawnOf(await this.read(id), this.site!);
	}
	async told(id: TileId): Promise<Told> {
		return toldOf(await this.read(id));
	}
	/** All squares of these tiles whose middle lies within so many metres of the southern walk. */
	async along(ids: readonly TileId[], within: number): Promise<Along> {
		const all: Told[] = [];
		for (const id of ids) all.push(await this.told(id));
		return alongOf(all, (t) => {
			const [x, z] = this.site!.corner(t);
			return away(x + TILE / 2, z + TILE / 2) < within;
		});
	}
}
