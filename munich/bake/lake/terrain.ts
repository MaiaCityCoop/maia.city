// The land around the lake from the same height pictures as the city's terrain. They were measured
// from above, trees included, so the low values are kept and what is left is smoothed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { type Box, toLonLat } from '../../city/geo';
import { CACHE } from '../fetch';
import { decodePng } from '../terrain';

const ZOOM = 14;
const TILE = 256;
/** The lake's own height in the pictures: 503.5 m over the whole of its middle. */
export const LAKE = 503.5;

const tiles = new Map<string, ReturnType<typeof decodePng>>();
async function tile(x: number, y: number) {
	const name = `${ZOOM}-${x}-${y}.png`;
	const known = tiles.get(name);
	if (known) return known;
	if (!existsSync(CACHE + name)) {
		const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`;
		const res = await fetch(url);
		if (!res.ok) throw new Error(`${url} answered ${res.status}`);
		writeFileSync(CACHE + name, Buffer.from(await res.arrayBuffer()));
	}
	const png = decodePng(readFileSync(CACHE + name));
	tiles.set(name, png);
	return png;
}

async function metres(x: number, z: number): Promise<number> {
	const [lon, lat] = toLonLat(x, z);
	const n = 2 ** ZOOM * TILE;
	const u = ((lon + 180) / 360) * n;
	const v = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
	const png = await tile(Math.floor(u / TILE), Math.floor(v / TILE));
	const at = (Math.floor(v % TILE) * png.width + Math.floor(u % TILE)) * png.channels;
	return png.pixels[at]! * 256 + png.pixels[at + 1]! + png.pixels[at + 2]! / 256 - 32768;
}

export type Grid = { box: Box; step: number; cols: number; rows: number; dm: number[] };

/** Decimetres over the lake's water, on a coarse grid. */
export async function landAround(box: Box, step: number): Promise<Grid> {
	const cols = Math.round((box.maxX - box.minX) / step) + 1;
	const rows = Math.round((box.maxZ - box.minZ) / step) + 1;
	let grid: number[] = [];
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++)
			grid.push((await metres(box.minX + c * step, box.minZ + r * step)) - LAKE);
	const over = (reach: number, take: (v: number[]) => number) =>
		grid.map((_, k) => {
			const [c, r] = [k % cols, Math.floor(k / cols)];
			const near: number[] = [];
			for (let j = Math.max(0, r - reach); j <= Math.min(rows - 1, r + reach); j++)
				for (let i = Math.max(0, c - reach); i <= Math.min(cols - 1, c + reach); i++)
					near.push(grid[j * cols + i]!);
			return take(near);
		});
	grid = over(1, (v) => v.sort((a, b) => a - b)[Math.floor(v.length * 0.25)]!);
	for (let i = 0; i < 3; i++) grid = over(1, (v) => v.reduce((a, b) => a + b, 0) / v.length);
	return { box, step, cols, rows, dm: grid.map((h) => Math.round(h * 10)) };
}
