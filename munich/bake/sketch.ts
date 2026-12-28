// Draws what a page shows before the map is there (engine/stream/early): what lies on the ground, a
// point for every four metres, and how much higher the ground is wherever a place brings its own.
//
//   bun munich/bake/sketch.ts
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pack } from '../city/pack';
import { bentLand } from '../engine/opening';
import { liftOf } from '../engine/stream/early/height';
import { paint } from '../engine/stream/early/land';
import { asset, ground } from '../gates/read';

export function sketch(): Uint8Array {
	const plain = ground();
	const lift = liftOf(plain, bentLand(plain, true));
	return gzipSync(pack({ land: paint(asset('ground').arrays), lift }, {}), { level: 9 });
}

if (import.meta.main) {
	const file = sketch();
	writeFileSync(new URL('../assets/early.bin', import.meta.url), file);
	console.log(`early.bin ${Math.round(file.length / 1000)} kB`);
}
