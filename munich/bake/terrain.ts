// The ground's height from the open terrain tiles on AWS (Terrarium encoding). They were measured
// from above, roofs and trees included, so the low values are kept and the rest smoothed away.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { toLonLat, WORLD } from '../city/geo';
import type { HeightMeta } from '../city/height';
import { CACHE } from './fetch';

const ZOOM = 14;
const STEP = 32;
const TILE = 256;

/** An 8-bit RGB or RGBA PNG, which is all this source serves. */
export function decodePng(file: Buffer): { width: number; channels: number; pixels: Uint8Array } {
	const width = file.readUInt32BE(16);
	const height = file.readUInt32BE(20);
	const channels = file[25] === 6 ? 4 : 3;
	const data: Buffer[] = [];
	for (let at = 8; at < file.length; ) {
		const size = file.readUInt32BE(at);
		if (file.toString('latin1', at + 4, at + 8) === 'IDAT')
			data.push(file.subarray(at + 8, at + 8 + size));
		at += 12 + size;
	}
	const raw = inflateSync(Buffer.concat(data));
	const line = width * channels;
	const pixels = new Uint8Array(line * height);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (line + 1)]!;
		for (let x = 0; x < line; x++) {
			const left = x >= channels ? pixels[y * line + x - channels]! : 0;
			const up = y ? pixels[(y - 1) * line + x]! : 0;
			const corner = y && x >= channels ? pixels[(y - 1) * line + x - channels]! : 0;
			pixels[y * line + x] = raw[y * (line + 1) + 1 + x]! + predict(filter, left, up, corner);
		}
	}
	return { width, channels, pixels };
}

function predict(filter: number, left: number, up: number, corner: number): number {
	if (filter === 1) return left;
	if (filter === 2) return up;
	if (filter === 3) return (left + up) >> 1;
	if (filter !== 4) return 0;
	const p = left + up - corner;
	const a = Math.abs(p - left);
	const b = Math.abs(p - up);
	const c = Math.abs(p - corner);
	return a <= b && a <= c ? left : b <= c ? up : corner;
}

const tiles = new Map<string, ReturnType<typeof decodePng>>();
async function tile(x: number, y: number) {
	const name = `${ZOOM}-${x}-${y}.png`;
	const known = tiles.get(name);
	if (known) return known;
	const path = CACHE + name;
	if (!existsSync(path)) {
		const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`;
		const res = await fetch(url);
		if (!res.ok) throw new Error(`${url} answered ${res.status}`);
		writeFileSync(path, Buffer.from(await res.arrayBuffer()));
	}
	const png = decodePng(readFileSync(path));
	tiles.set(name, png);
	return png;
}

async function metres(x: number, z: number): Promise<number> {
	const [lon, lat] = toLonLat(x, z);
	const n = 2 ** ZOOM;
	const r = (lat * Math.PI) / 180;
	const u = ((lon + 180) / 360) * n * TILE;
	const v = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n * TILE;
	const png = await tile(Math.floor(u / TILE), Math.floor(v / TILE));
	const at = (Math.floor(v % TILE) * png.width + Math.floor(u % TILE)) * png.channels;
	return png.pixels[at]! * 256 + png.pixels[at + 1]! + png.pixels[at + 2]! / 256 - 32768;
}

const spread = (
	grid: number[],
	cols: number,
	rows: number,
	reach: number,
	take: (v: number[]) => number
) =>
	grid.map((_, k) => {
		const near: number[] = [];
		const c = k % cols;
		const r = Math.floor(k / cols);
		for (let j = Math.max(0, r - reach); j <= Math.min(rows - 1, r + reach); j++)
			for (let i = Math.max(0, c - reach); i <= Math.min(cols - 1, c + reach); i++)
				near.push(grid[j * cols + i]!);
		return take(near);
	});

/** South of here the high bank over the Isar gets its slope back; what stands north of it was built
 * on the smooth land. */
const STEEP = { from: 2304, full: 2496 } as const;
/** Metres the land has to rise within a few steps to count as a high bank. */
const RISE = { least: 7, sure: 11 } as const;

const soft = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** Half the share of a smoothed ramp that stays slope. */
const SHORT = 0.17;

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Smoothing takes the roofs away and with them the edge of every high bank, until it is a ramp of
 * two hundred metres. Here such a ramp is told from the land below and above it: only its middle
 * stays slope, the rest lies as flat as the land it leads to. */
function banked(grid: number[], middle: number[], cols: number, minZ: number): number[] {
	const rows = grid.length / cols;
	const even = (take: (v: number[]) => number) =>
		spread(spread(middle, cols, rows, 4, take), cols, rows, 2, mean);
	const low = even((v) => Math.min(...v));
	const high = even((v) => Math.max(...v));
	return grid.map((h, k) => {
		const rise = high[k]! - low[k]!;
		const share =
			soft(STEEP.from, STEEP.full, minZ + Math.floor(k / cols) * STEP) *
			soft(RISE.least, RISE.sure, rise);
		if (!share) return h;
		const up = soft(0.5 - SHORT, 0.5 + SHORT, (middle[k]! - low[k]!) / rise);
		return h + (low[k]! + rise * up - h) * share;
	});
}

/** The pitch of the stadium on Grünwalder Straße, which was made level: its middle, the way it
 * lies, half its length and width, and its height over Marienplatz: that of the street beside it,
 * for the measured land carries the stands. */
const PITCH = { at: [-76.7, 2936.1], way: [0.954, 0.299], half: [52.5, 34], high: 12.4 } as const;
/** Metres around it that are as level as the pitch, and where the land is itself again. */
const AROUND = [32, 66] as const;

function levelled(x: number, z: number, h: number): number {
	const { at, way, half, high } = PITCH;
	const [dx, dz] = [x - at[0], z - at[1]];
	const off = Math.hypot(
		Math.max(Math.abs(dx * way[0] + dz * way[1]) - half[0], 0),
		Math.max(Math.abs(dz * way[0] - dx * way[1]) - half[1], 0)
	);
	return h + (high - h) * (1 - soft(...AROUND, off));
}

export async function bakeTerrain(): Promise<{ meta: HeightMeta; cm: Int16Array }> {
	const box = {
		minX: WORLD.minX - 256,
		minZ: WORLD.minZ - 256,
		maxX: WORLD.maxX + 256,
		maxZ: WORLD.maxZ + 256
	};
	const cols = (box.maxX - box.minX) / STEP + 1;
	const rows = (box.maxZ - box.minZ) / STEP + 1;
	let grid: number[] = [];
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++)
			grid.push(await metres(box.minX + c * STEP, box.minZ + r * STEP));
	const ranked = (share: number) => (v: number[]) =>
		v.sort((a, b) => a - b)[Math.floor(v.length * share)]!;
	const evened = (share: number, turns: number) => {
		let out = spread(grid, cols, rows, 3, ranked(share));
		for (let i = 0; i < turns; i++) out = spread(out, cols, rows, 2, mean);
		return out;
	};
	grid = banked(evened(0.3, 3), evened(0.5, 2), cols, box.minZ);
	const zero = grid[Math.round(-box.minZ / STEP) * cols + Math.round(-box.minX / STEP)]!;
	const cm = Int16Array.from(grid, (h, k) => {
		const [c, r] = [k % cols, Math.floor(k / cols)];
		return Math.round(levelled(box.minX + c * STEP, box.minZ + r * STEP, h - zero) * 100);
	});
	return { meta: { box, cols, rows, step: STEP }, cm };
}
