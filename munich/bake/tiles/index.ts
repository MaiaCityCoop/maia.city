// Cuts the baked city into the tiles a small machine streams (munich/assets/tiles).
//
//   bun munich/bake/tiles/index.ts
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type Arrays, pack, unpack } from '../../city/pack';
import type { TileNote } from '../../engine/stream/contract';
import { weightOf } from '../../engine/stream/contract';
import { type HouseMeta, readTile } from '../../engine/stream/houses/data';
import { type FarMeta, KINDS, sheetsOf } from '../../engine/stream/houses/mason';
import { cutHouses, type HouseFile } from './cut';
import { farFile } from './far';
import { readTown } from './town';

export const TILES = new URL('../../assets/tiles/', import.meta.url).pathname;

/** What each kind of a tile will weigh on the card, by building it; the skins' picture is there
 * already, so its rows do not count. */
export function noteOf(id: string, { arrays, meta }: HouseFile): TileNote {
	const file = unpack<HouseMeta>(pack(arrays, meta).buffer as ArrayBuffer);
	const tile = readTile(file);
	const bytes: Record<string, number> = {};
	for (const kind of KINDS) {
		const sheets = sheetsOf(tile, kind, { take: () => 0 });
		const all = sheets.reduce((n, s) => n + weightOf({ ...s, skins: undefined }), 0);
		if (all) bytes[kind] = all;
	}
	return { id, box: meta.box, bytes, ...(meta.instead && { instead: meta.instead }) };
}

export function bakeTiles(): Map<string, { arrays: Arrays; meta: object }> {
	const town = readTown();
	const cut = cutHouses(town);
	const { arrays } = farFile(town, [...cut.keys()]);
	const tiles = [...cut].map(([id, file]) => noteOf(id, file));
	const meta: FarMeta = { tiles };
	return new Map<string, { arrays: Arrays; meta: object }>([['far', { arrays, meta }], ...cut]);
}

if (import.meta.main) {
	const baked = [...bakeTiles()];
	mkdirSync(TILES, { recursive: true });
	for (const old of readdirSync(TILES))
		if (/^(far|\d+(-\d+)?)\.bin$/.test(old)) rmSync(TILES + old);
	const sizes = baked.map(([name, { arrays, meta }]) => {
		const file = gzipSync(pack(arrays, meta), { level: 9 });
		writeFileSync(`${TILES}${name}.bin`, file);
		return { name, size: file.length };
	});
	const all = sizes.reduce((n, { size }) => n + size, 0);
	const [far, ...tiles] = sizes;
	const most = tiles.reduce((a, b) => (b.size > a.size ? b : a));
	const kB = (n: number) => `${(n / 1000).toFixed(0)} kB`;
	console.log(
		`far ${kB(far!.size)}; ${tiles.length} tiles, ${kB(all - far!.size)}, most ${kB(most.size)}`
	);
}
