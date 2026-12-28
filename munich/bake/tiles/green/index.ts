// Cuts all that grows in the city into what a small machine streams (munich/assets/green): one list
// of every tree, a file of hedges and beds for each tile that has some, and a list of those tiles.
//
//   bun munich/bake/tiles/green/index.ts
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type Arrays, pack } from '../../../city/pack';
import { type TileNote, weightOf } from '../../../engine/stream/contract';
import { KINDS, sheetsOf } from '../../../engine/stream/green/gardener';
import { type PlotsFile, readPlotsOf } from '../../../engine/stream/green/plots';
import { readGreen } from './map';
import { cutPlots } from './plots';
import { treesFile } from './trees';

export const GREEN = new URL('../../../assets/green/', import.meta.url).pathname;

/** What the hedges and the beds of a tile weigh on the card, counted on the real things. */
function noteOf(id: string, file: PlotsFile): TileNote {
	const plots = readPlotsOf(file);
	const bytes = KINDS.map((kind): [string, number] => [
		kind,
		sheetsOf(plots, kind).reduce((n, sheet) => n + weightOf(sheet), 0)
	]);
	return { id, box: file.meta.box, bytes: Object.fromEntries(bytes) };
}

export function bakeGreen(green = readGreen()): Map<string, { arrays: Arrays; meta: object }> {
	const plots = cutPlots(green);
	const tiles = [...plots].map(([id, file]) => noteOf(id, file));
	return new Map<string, { arrays: Arrays; meta: object }>([
		['trees', treesFile(green)],
		['plots', { arrays: {}, meta: { tiles } }],
		...plots
	]);
}

if (import.meta.main) {
	const baked = bakeGreen();
	mkdirSync(GREEN, { recursive: true });
	for (const old of readdirSync(GREEN)) if (old.endsWith('.bin')) rmSync(GREEN + old);
	const sizes = [...baked].map(([name, { arrays, meta }]): [string, number] => {
		const file = gzipSync(pack(arrays, meta), { level: 9 });
		writeFileSync(`${GREEN}${name}.bin`, file);
		return [name, file.length / 1000];
	});
	for (const [name, kB] of sizes.slice(0, 2)) console.log(name, `${kB.toFixed(0)} kB`);
	const own = sizes.slice(2).map(([, kB]) => kB);
	const sum = own.reduce((a, b) => a + b, 0);
	console.log(
		`${own.length} tiles, ${sum.toFixed(0)} kB, the largest ${Math.max(...own).toFixed(0)}`
	);
}
