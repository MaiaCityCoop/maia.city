// Bakes the downloaded map into the files the browser loads (munich/assets). The same map always
// gives the same bytes.
//
//   bun munich/bake/fetch.ts   once, downloads the map
//   bun munich/bake/index.ts   bakes it
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { heightField } from '../city/height';
import { pack, type Arrays } from '../city/pack';
import { bakeBuildings } from './buildings';
import { bakeGround } from './ground';
import { bakeProps } from './props';
import { bakeStreets, type Street } from './streets';
import { bakeTerrain } from './terrain';

const ASSETS = new URL('../assets/', import.meta.url).pathname;

function save(name: string, arrays: Arrays, meta: object): void {
	const file = gzipSync(pack(arrays, meta), { level: 9 });
	writeFileSync(`${ASSETS}${name}.bin`, file);
	const shown = JSON.stringify(meta, (k, v) =>
		k === 'names' || k === 'places' || k === 'kinds' ? undefined : v
	);
	console.log(`${name}: ${(file.length / 1024).toFixed(0)} KB ${shown}`);
}

function saveStreets(streets: Street[]): void {
	const kinds = [...new Set(streets.map((s) => s.kind))];
	const names = [...new Set(streets.map((s) => s.name))];
	const info = streets.flatMap((s) => [
		kinds.indexOf(s.kind),
		names.indexOf(s.name),
		Math.round(s.width * 10),
		s.oneway ? 1 : 0,
		s.line.length
	]);
	const points = streets.flatMap((s) =>
		s.line.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)])
	);
	save(
		'streets',
		{ info: new Uint16Array(info), points: new Int32Array(points) },
		{ count: streets.length, kinds, names }
	);
}

const terrain = await bakeTerrain();
save('terrain', { cm: terrain.cm }, terrain.meta);
const { areas, streets } = bakeStreets();
saveStreets(streets);
const ground = bakeGround(areas);
save('ground', ground.arrays, ground.meta);
const buildings = bakeBuildings(heightField(terrain.meta, terrain.cm));
save('buildings', buildings.arrays, buildings.meta);
const props = bakeProps();
save('props', props.arrays, props.meta);
