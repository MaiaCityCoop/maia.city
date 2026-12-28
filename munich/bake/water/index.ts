// Bakes rivers, streams and lakes into munich/assets/water.bin: how high the water stands, where
// it runs, what lies under it. Needs the downloaded map (bake/fetch.ts) and the baked terrain.
//
//   bun munich/bake/water/index.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { heightField, type HeightAt, type HeightMeta } from '../../city/height';
import { type Arrays, unpack } from '../../city/pack';
import {
	CELLS,
	type LayerName,
	LAYERS,
	NAMES,
	PROPS,
	squeeze,
	TILE,
	type WaterMeta
} from '../../engine/water/file';
import { bedOf, type Places, placesOf, propsOf } from './bed';
import { tight } from '../tight';
import { type Cells, cellsOf, distance } from './cells';
import { type Run, runsOf } from './courses';
import { flowOf, roughOf } from './flow';
import { levelsOf, soften, spread } from './levels';
import { piersOf } from './piers';
import { FRAME, shapesOf } from './shapes';
import { dryWays } from './ways';

const ASSETS = new URL('../../assets/', import.meta.url).pathname;

export function terrain(): HeightAt {
	const plain = gunzipSync(readFileSync(`${ASSETS}terrain.bin`));
	const bytes = plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength);
	const { meta, arrays } = unpack<HeightMeta>(bytes as ArrayBuffer);
	return heightField(meta, arrays.cm as Int16Array);
}

/** Metres beyond the outline that are kept, so a card can blend at the edge. */
const KEPT = -2.6;

export function bakeWater(height: HeightAt): { arrays: Arrays; meta: WaterMeta } {
	const shapes = shapesOf();
	const cells = cellsOf(shapes.all);
	const edge = distance(cells, shapes.all, 12);
	const runs = runsOf(shapes.streams, shapes.weirs, height);
	const places = placesOf(cells, edge, runs);
	const { level, lake } = levelsOf(cells, edge, shapes, runs, places, height);
	const ground = { cells, edge, shapes, runs, places, lake };
	const { bed, bank, stony, weir } = bedOf(ground);
	const over = dryWays(cells, edge, bed);
	const ask = { cells, edge, bed, level, lake, runs, places, piers: piersOf() };
	const flow = flowOf(ask);
	const rough = roughOf(ask, flow, weir);
	const swing = swingOf(cells, places, runs, lake);
	spread(cells, edge, level, bed, bank, stony, swing, flow.x, flow.z);
	const props = propsOf(ground, bed);
	const values = {
		level,
		bed,
		bank,
		stony,
		rough,
		edge,
		flowX: flow.x,
		flowZ: flow.z,
		swing
	};
	return {
		meta: {
			tiles: 0,
			minX: FRAME.minX,
			minZ: FRAME.minZ,
			wide: FRAME.cols / TILE,
			high: FRAME.rows / TILE
		},
		arrays: {
			...tiled(cells, values, edge),
			props: Float32Array.from(props.flatMap((p) => [PROPS.indexOf(p.kind), p.x, p.z, p.size])),
			// Metres of street that pass over water on a bridge: from x, z to x, z in centimetres.
			over: Int32Array.from(over.flat(2), (v) => Math.round(v * 100)),
			// The outlines themselves, for the walls: points in centimetres, and how many each has.
			ringSizes: Uint16Array.from(shapes.all, (r) => r.length),
			ringPoints: Int32Array.from(shapes.all.flat(2), (v) => Math.round(v * 100))
		}
	};
}

/** Only the Isar swells much: the streams are let in through gates, and the lakes hardly move. */
function swingOf(cells: Cells, places: Places, runs: readonly Run[], lake: Uint8Array) {
	const swing = Float32Array.from(lake, (still, i) => {
		if (still) return 0;
		return runs[places.run[i]!]?.name.includes('Isar') ? 1 : 0.2;
	});
	soften(cells, swing, () => 1, 12);
	return swing;
}

function tiled(cells: Cells, values: Record<LayerName, Float32Array>, edge: Float32Array): Arrays {
	const slots = new Map<number, number>();
	const wide = FRAME.cols / TILE;
	const tileOf = (i: number) =>
		Math.floor(cells.row[i]! / TILE) * wide + Math.floor(cells.col[i]! / TILE);
	for (let i = 0; i < cells.count; i++) {
		if (edge[i]! < KEPT) continue;
		const t = tileOf(i);
		if (!slots.has(t)) slots.set(t, 0);
	}
	const tiles = [...slots.keys()].sort((a, b) => a - b);
	tiles.forEach((t, k) => slots.set(t, k));
	const out: Arrays = { tiles: Uint16Array.from(tiles) };
	for (const name of NAMES) {
		const all = new Float32Array(tiles.length * CELLS);
		const set = new Uint8Array(all.length);
		for (let i = 0; i < cells.count; i++) {
			const slot = slots.get(tileOf(i));
			if (slot === undefined) continue;
			const at = slot * CELLS + (cells.row[i]! % TILE) * TILE + (cells.col[i]! % TILE);
			all[at] = values[name][i]!;
			set[at] = 1;
		}
		// Land keeps the value before it, which costs nothing in the file; its edge says it is land.
		let last = 0;
		for (let i = 0; i < all.length; i++)
			if (set[i]) last = all[i]!;
			else all[i] = name === 'edge' ? -12 : last;
		out[name] = squeeze(all, LAYERS[name]);
	}
	return out;
}

if (import.meta.main) {
	const { arrays, meta } = bakeWater(terrain());
	meta.tiles = arrays.tiles!.length;
	const file = tight(arrays, meta);
	writeFileSync(`${ASSETS}water.bin`, file);
	console.log(`water: ${(file.length / 1024).toFixed(0)} KB ${JSON.stringify(meta)}`);
	for (const [name, a] of Object.entries(arrays))
		console.log(
			`  ${name} ${(gzipSync(a as Uint8Array, { level: 9 }).length / 1024).toFixed(0)} KB`
		);
}
