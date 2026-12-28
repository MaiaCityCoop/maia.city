// The baked map as the stand-alone page finds it: beside itself, in assets/.
import { DATA } from '../versions';
import { GAMES } from '../modules/list';
import { Room } from '../modules/play/room';
import { floors } from './floors' with { type: 'macro' };
import { greens, groundTiles, stones, tiles, waterTiles } from './tiles' with { type: 'macro' };

export const NAMES = [
	'terrain',
	'ground',
	'buildings',
	'props',
	'streets',
	'lines',
	'water',
	'lake',
	'under'
] as const;
type Name = (typeof NAMES)[number];

/** Floors of the stations whose light is baked; each lies in a file of its own. */
export const STATIONS: string[] = floors();

/** The houses cut into tiles, for whoever builds only what is near (engine/stream). */
export const TILES: string[] = tiles();
/** And what grows. */
export const GREENS: string[] = greens();
export const GROUND: string[] = groundTiles();
export const WATER: string[] = waterTiles();
/** What is moulded of stone: the names of a set's files, and where each of them lies. */
export const STONE: Record<string, string[]> = stones();
export const stoneFiles = (at: (path: string) => string) =>
	Object.fromEntries(
		Object.entries(STONE).map(([set, ids]) => [
			set,
			Object.fromEntries(ids.map((id) => [id, at(`tiles/stone/${set}/${id}`)]))
		])
	);

export const files = {
	...(Object.fromEntries(NAMES.map((n) => [n, `assets/${n}.bin`])) as Record<Name, string>),
	stations: Object.fromEntries(STATIONS.map((s) => [s, `assets/under-${s}.bin`])),
	kept: Object.fromEntries(DATA.map((d) => [d, `assets/kept/${d}.bin`])),
	tiles: {
		houses: Object.fromEntries(TILES.map((id) => [id, `assets/tiles/${id}.bin`])),
		green: Object.fromEntries(GREENS.map((id) => [id, `assets/green/${id}.bin`])),
		street: 'assets/street/things.bin',
		ground: Object.fromEntries(GROUND.map((id) => [id, `assets/tiles/ground/${id}.bin`])),
		water: Object.fromEntries(WATER.map((id) => [id, `assets/tiles/water/${id}.bin`])),
		stone: stoneFiles((path) => `assets/${path}.bin`),
		worker: 'assets/tiles/builder.js'
	}
};

/** What is fetched when somebody comes near a game: its worker, QuickJS and the game itself. */
export const modules = {
	player: 'assets/modules/player.js',
	quickjs: 'assets/modules/quickjs.wasm',
	// This page is one script, so what draws a game is in it already.
	room: async () => ({ Room }),
	games: Object.fromEntries(
		GAMES.map(({ name, runs }) => [
			name,
			`assets/modules/${name}.${runs === 'wasm' ? 'wasm' : 'js.txt'}`
		])
	)
};
