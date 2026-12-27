// Bakes the downloaded map into the files the browser loads (munich/assets). The same map always
// gives the same bytes.
//
//   bun munich/bake/fetch.ts   once, downloads the map
//   bun munich/bake/index.ts   bakes it, or only the files named behind it: buildings props
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { heightField } from '../city/height';
import { pack, type Arrays } from '../city/pack';
import { bakeBuildings } from './buildings';
import { laidFlat } from './flat';
import { bakeGround } from './ground';
import { indoors, outdoors } from './indoors';
import { bakeProps } from './props';
import { bakeStreets, type Street } from './streets';
import { landWithBrooks } from './water/valley';
import { withWays } from './ways';
import { wellsOf } from './ways/town';

const ASSETS = new URL('../assets/', import.meta.url).pathname;

function save(name: string, arrays: Arrays, meta: object): void {
	const file = gzipSync(pack(arrays, meta), { level: 9 });
	writeFileSync(`${ASSETS}${name}.bin`, file);
	const shown = JSON.stringify(meta, (k, v) =>
		k === 'names' || k === 'places' || k === 'kinds' ? undefined : v
	);
	console.log(`${name}: ${(file.length / 1024).toFixed(0)} KB ${shown}`);
}

function packStreets(streets: Street[]) {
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
	return {
		arrays: { info: new Uint16Array(info), points: new Int32Array(points) },
		meta: { count: streets.length, kinds, names }
	};
}

const named = process.argv.slice(2);
const wanted = (name: string) => !named.length || named.includes(name);

const terrain = await landWithBrooks();
if (wanted('terrain')) save('terrain', { cm: terrain.cm }, terrain.meta);
const { areas, streets } = bakeStreets();
if (wanted('ground')) {
	const ground = bakeGround(areas);
	ground.arrays.index = laidFlat(ground.arrays, heightField(terrain.meta, terrain.cm));
	save('ground', ground.arrays, ground.meta);
}
if (wanted('buildings') || wanted('streets')) {
	const height = heightField(terrain.meta, terrain.cm);
	const buildings = bakeBuildings(height);
	const own = packStreets(outdoors(streets, indoors(buildings.arrays)));
	if (wanted('buildings')) {
		// Every inner courtyard gets a way in, where the map draws one if it does.
		const files = { buildings: buildings.arrays, streets: own, wells: wellsOf(ASSETS), height };
		const { arrays, found } = withWays(files);
		save('buildings', arrays, buildings.meta);
		console.log(`${found.yards.length} yards opened, ${found.shut.length} still shut`);
	}
	if (wanted('streets')) save('streets', own.arrays, own.meta);
}
if (wanted('props')) {
	const props = bakeProps();
	save('props', props.arrays, props.meta);
}
