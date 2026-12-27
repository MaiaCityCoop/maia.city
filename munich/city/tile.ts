// The map cut into tiles. A tile is a piece of the Earth's published grid WorldCRS84Quad, and its
// digits are its name: every digit cuts in four, 0 north-west, 1 north-east, 2 south-west, 3
// south-east. Our metres run evenly along longitude and latitude, so here a tile is a plain
// rectangle, 408 metres wide and 612 deep. Pure numbers, no three.js.
import { type Box, toLocal, toLonLat, WORLD } from './geo';

/** One digit 0 to 3 per level. */
export type TileId = string;
/** The level whose tiles are fetched, built and let go as one. */
export const DIGITS = 16;

/** Degrees along one side. */
const sideOf = (digits: number) => 180 / 2 ** (digits - 1);

/** Which tile a place lies in. */
export function tileAt(x: number, z: number, digits = DIGITS): TileId {
	const [lon, lat] = toLonLat(x, z);
	const side = sideOf(digits);
	const [column, row] = [Math.floor((lon + 180) / side), Math.floor((90 - lat) / side)];
	let id = '';
	for (let bit = digits - 1; bit >= 0; bit--)
		id += (Math.floor(column / 2 ** bit) % 2) + 2 * (Math.floor(row / 2 ** bit) % 2);
	return id;
}

/** The metres a tile covers. */
export function boxOf(id: TileId): Box {
	let [column, row] = [0, 0];
	for (const digit of id) {
		column = column * 2 + (Number(digit) % 2);
		row = row * 2 + (Number(digit) >> 1);
	}
	const side = sideOf(id.length);
	const [minX, minZ] = toLocal(column * side - 180, 90 - row * side);
	const [maxX, maxZ] = toLocal((column + 1) * side - 180, 90 - (row + 1) * side);
	return { minX, minZ, maxX, maxZ };
}

/** All tiles that touch a piece of the map, from north to south. */
export function tilesIn(box: Box = WORLD, digits = DIGITS): TileId[] {
	const first = boxOf(tileAt(box.minX, box.minZ, digits));
	const [wide, deep] = [first.maxX - first.minX, first.maxZ - first.minZ];
	const out: TileId[] = [];
	for (let z = first.minZ + deep / 2; z - deep / 2 < box.maxZ; z += deep)
		for (let x = first.minX + wide / 2; x - wide / 2 < box.maxX; x += wide)
			out.push(tileAt(x, z, digits));
	return out;
}

/** Metres from a place to a box; 0 inside it. */
export const awayFrom = (box: Box, x: number, z: number): number =>
	Math.hypot(Math.max(box.minX - x, 0, x - box.maxX), Math.max(box.minZ - z, 0, z - box.maxZ));
