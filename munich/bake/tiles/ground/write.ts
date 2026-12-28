// Writes the files of a part that lies in tiles into their folder, in the place of those that were
// there: 'far', and every tile by its digits.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type Arrays, pack } from '../../../city/pack';

/** Says what it wrote. */
export function written(
	folder: string,
	files: ReadonlyMap<string, { arrays: Arrays; meta: object }>
): string {
	mkdirSync(folder, { recursive: true });
	for (const old of readdirSync(folder))
		if (/^(far|land|\d+)\.bin$/.test(old)) rmSync(folder + old);
	const sizes = [...files].map(([name, { arrays, meta }]) => {
		const file = gzipSync(pack(arrays, meta), { level: 9 });
		writeFileSync(`${folder}${name}.bin`, file);
		return { name, size: file.length };
	});
	const tiles = sizes.filter(({ name }) => /^\d/.test(name)).map(({ size }) => size);
	const kB = (n: number) => `${(n / 1000).toFixed(0)} kB`;
	const all = tiles.reduce((n, size) => n + size, 0);
	const first = sizes
		.filter(({ name }) => !/^\d/.test(name))
		.map((it) => `${it.name} ${kB(it.size)}`);
	return `${first.join(', ')}; ${tiles.length} tiles, ${kB(all)}, most ${kB(Math.max(...tiles))}`;
}
