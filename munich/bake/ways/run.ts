// Adds the ways into the yards to the houses that are baked already, without baking them again.
//
//   bun munich/bake/ways/run.ts          writes munich/assets/buildings.bin
//   bun munich/bake/ways/run.ts look     only says what it would find
import { readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { heightField, type HeightMeta } from '../../city/height';
import { pack, unpack } from '../../city/pack';
import { withWays } from './index';
import { WORDS } from './sheds';
import { wellsOf } from './town';

const ASSETS = new URL('../../assets/', import.meta.url).pathname;
const read = <M>(name: string) =>
	unpack<M>(new Uint8Array(gunzipSync(readFileSync(`${ASSETS}${name}.bin`))).buffer);

const HOUSES = `${ASSETS}buildings.bin`;
const seen = statSync(HOUSES).mtimeMs;
const { meta, arrays } = read<object>('buildings');
const terrain = read<HeightMeta>('terrain');
const start = performance.now();
const { arrays: all, found } = withWays({
	buildings: arrays,
	streets: read<{ kinds: string[] }>('streets'),
	wells: wellsOf(ASSETS),
	height: heightField(terrain.meta, terrain.arrays.cm as Int16Array)
});
const { ways, yards, shut } = found;
const tally = <T>(list: readonly T[]) =>
	JSON.stringify(
		Object.fromEntries([...new Set(list)].map((k) => [k, list.filter((v) => v === k).length]))
	);
console.log(`${yards.length} yards opened in ${Math.round(performance.now() - start)} ms`);
const count = (words: ArrayLike<number> | undefined) => (words?.length ?? 0) / WORDS;
console.log(`${count(all.sheds)} of ${count(arrays.sheds)} sheds have found a wall`);
console.log('yard behind yard', tally(ways.map((w) => w.depth)), tally(ways.map((w) => w.kind)));
for (const { at, area, why } of shut)
	console.log('still shut', at.join(' '), Math.round(area), 'm2:', why);
if (process.argv[2] !== 'look') {
	// Whoever has baked the houses meanwhile must not lose them.
	if (statSync(HOUSES).mtimeMs !== seen) throw new Error('The houses are new: run this again.');
	// Written beside it and moved, so that nobody ever reads half a file.
	writeFileSync(`${HOUSES}.new`, gzipSync(pack(all, meta), { level: 9 }));
	renameSync(`${HOUSES}.new`, HOUSES);
	console.log('written');
}
