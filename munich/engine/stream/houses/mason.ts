// Builds houses beside the page: fetches a tile, reads it, and hands over plain arrays. It lives in
// a worker (worker.ts); where none may run it does the same on the page. The shapes come from the
// very code that builds the whole city (engine/facades), so a house looks the same either way.
import { Color, Matrix4 } from 'three';
import { load } from '../../../city/pack';
import { awayFrom, type TileId } from '../../../city/tile';
import { piles } from '../../facades/blocks';
import { crown } from '../../facades/dormers';
import type { House } from '../../facades/houses';
import { relief } from '../../facades/relief';
import { matrixOf, shedsOf, thingsOn } from '../../facades/roofscape';
import { Rooftop } from '../../facades/rooftop';
import { Soup } from '../../facades/soup';
import { trim } from '../../facades/trim';
import { shell } from '../../yards/gate/shell';
import type { Sheet, TileNote } from '../contract';
import { type Coarse, coarseOf, coarseStanding } from '../early/coarse';
import { isLost, unlessLost } from '../lost';
import { Rows } from '../rows';
import { type HouseMeta, type HouseTile, readTile } from './data';
import { type FarFile, type FarTown, farTown } from './far';
import { ballOf, bytesOf, ROOM, type Room, slim } from './slim';
import { type Standing, standingIn } from './solid';

/** Plain bodies; the ways through them; chimneys and sheds; cornices and shops; dormers. */
export const KINDS = ['body', 'gate', 'things', 'trim', 'crown'] as const;
export type HouseKind = (typeof KINDS)[number];
/** Metres around the eye in which what stands out of a wall by a hand's breadth is modelled. */
export const AROUND = 74;
/** Tiles kept read, for the relief around the eye and for what is asked next. */
const KEPT = 9;

export type FarMeta = { tiles: TileNote[] };
/** Where the files lie: 'far' and every tile by its name. */
export type Addresses = Readonly<Record<string, string>>;
export type Opened = FarTown & FarMeta;

function copies(tile: HouseTile, houses: House[]): Sheet[] {
	const all = [
		...houses.filter((h) => !h.core).flatMap((h) => thingsOn(h, tile.baked)),
		...shedsOf(tile.sheds)
	];
	if (!all.length) return [];
	const [matrix, colour] = [new Matrix4(), new Color()];
	const [place, tint] = [new Float32Array(all.length * 16), new Float32Array(all.length * 3)];
	all.forEach((it, i) => {
		matrixOf(it, matrix).toArray(place, i * 16);
		colour.setRGB(it.rgb[0] / 255, it.rgb[1] / 255, it.rgb[2] / 255).toArray(tint, i * 3);
	});
	const spots = Float32Array.from(
		{ length: all.length * 3 },
		(_, k) => all[(k / 3) | 0]!.at[k % 3]!
	);
	const [x, y, z, far] = ballOf(spots);
	return [
		{
			rows: [
				{ name: 'instanceMatrix', array: place, size: 16 },
				{ name: 'instanceColor', array: tint, size: 3 }
			],
			index: new Uint16Array(0),
			// The longest of them is a row of garages.
			ball: [x, y, z, far + 12],
			copies: all.length
		}
	];
}

/** One kind of one tile as sheets. */
export function sheetsOf(tile: HouseTile, kind: HouseKind, room: Room): Sheet[] {
	const { houses } = tile;
	if (kind === 'body')
		return slim(
			lots(houses).flatMap((lot) => piles(lot, tile.baked, false)),
			room
		);
	if (kind === 'things') return copies(tile, houses);
	if (kind === 'gate') {
		const soup = new Soup();
		const drawn = new Set(houses.map(({ i }) => i));
		const find = (i: number) => tile.all[i];
		for (const h of houses)
			for (const way of h.land!.ways)
				if (way.outer.house === h.i && drawn.has(h.i)) shell(soup, way, find);
		return slim([soup], room);
	}
	const some = lots(houses.filter(({ core }) => core)).map((lot) => {
		const soup = new Soup();
		for (const h of lot) {
			const roof = new Rooftop(h, tile.baked);
			if (kind === 'trim') trim(soup, h, roof);
			else crown(soup, h, roof, true);
		}
		return soup;
	});
	return slim(some, room);
}

/** A few houses at a time, so that no sheet gets much larger than one frame can send. */
const LOT = 16;
const lots = (houses: House[], many = LOT): House[][] =>
	Array.from({ length: Math.ceil(houses.length / many) }, (_, k) =>
		houses.slice(k * many, (k + 1) * many)
	);

/** Metres from a house's box to a place. */
function off(h: House, x: number, z: number): number {
	const [xs, zs] = [h.rings[0]!.map((s) => s.ax), h.rings[0]!.map((s) => s.az)];
	const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
	return Math.hypot((x0 + x1) / 2 - x, (z0 + z1) / 2 - z) - Math.hypot(x1 - x0, z1 - z0) / 2;
}

export class Mason {
	private readonly rows = new Rows(ROOM);
	private readonly read = new Map<TileId, Promise<HouseTile>>();
	private files: Addresses = {};
	private tiles: TileNote[] = [];
	/** The small file with all houses, for whoever has to do with those while a tile is missing. */
	private town: FarFile = {};

	/** Opens the city: everything far away at once, the houses too that some part takes the place of. */
	async open(files: Addresses): Promise<Opened> {
		this.files = files;
		const { arrays, meta } = await load<FarMeta>(files.far!);
		this.tiles = meta.tiles;
		this.town = arrays;
		return { ...meta, ...farTown(arrays) };
	}

	/** A tile, fetched and read; the ones asked for last are kept. */
	private tile(id: TileId): Promise<HouseTile> {
		const known =
			this.read.get(id) ?? load<HouseMeta>(this.files[id]!).then((file) => readTile(file));
		this.read.delete(id);
		this.read.set(id, known);
		// Who asks again after a failure gets a new try.
		known.catch(() => this.read.delete(id));
		for (const old of this.read.keys()) if (this.read.size > KEPT) this.read.delete(old);
		return known;
	}

	async build(id: TileId, kind: HouseKind): Promise<Sheet[]> {
		return sheetsOf(await this.tile(id), kind, this.rows);
	}

	/** What stands out of the walls around a place by a hand's breadth, the nearest houses first, and
	 * no more than so many bytes of it; `there` are the parts that stand in the place of some. */
	async relief(x: number, z: number, most: number, there: readonly string[]): Promise<Sheet[]> {
		const near = this.tiles.filter(
			({ box, instead }) => awayFrom(box, x, z) < AROUND && !there.includes(instead ?? '')
		);
		const some = await Promise.all(near.map(({ id }) => this.tile(id).catch(unlessLost)));
		const tiles = some.filter((tile) => !!tile);
		const all = tiles
			.flatMap(({ houses }) => houses)
			.filter(({ core }) => core)
			.map((h) => ({ h, far: off(h, x, z) }))
			.filter(({ far }) => far < AROUND)
			.sort((a, b) => a.far - b.far)
			.map(({ h }) => h);
		const soups: Soup[] = [];
		let bytes = 0;
		for (const lot of lots(all, 6)) {
			const soup = new Soup();
			for (const h of lot) relief(soup, h, { x, z }, all);
			bytes += bytesOf(soup);
			if (bytes > most) break;
			soups.push(soup);
		}
		return slim(soups, this.rows);
	}

	/** The walls of a tile's houses, for whoever walks into them. Where its file is lost for good, those
	 * of the houses as they look from afar: nobody is locked out, and nobody walks through a house. */
	async standing(id: TileId): Promise<Standing> {
		try {
			return standingIn(await this.tile(id));
		} catch (why) {
			if (!isLost(why)) throw why;
			return coarseStanding(
				this.town,
				this.tiles.findIndex((it) => it.id === id)
			);
		}
	}

	/** All houses as walls and roofs, until the map is there. */
	async coarse(): Promise<Coarse> {
		return coarseOf(this.town);
	}

	/** Rows of the skins' picture that nothing on the card reads any more. */
	free(first: number, many: number): void {
		this.rows.give(first, many);
	}
}
