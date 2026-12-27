// The same surfaces at half the size, for phones: a third of the way to download, and all that the
// lighter city puts on the card anyway (engine/render/carry.ts). To be run after grown.bin changed.
//
//   bun munich/bake/materials/grown/small.ts
import { writeFileSync } from 'node:fs';
import { type Arrays, pack } from '../../../city/pack';
import { NAMES, PICTURES, SIDE } from '../../../engine/materials/names';
import { halve, type Level } from '../../../engine/materials/squeeze';
import { write } from '../picture';
import { open } from './read';

const FILE = new URL('../../../assets/materials/grown-small.bin', import.meta.url).pathname;
/** WebP qualities; at half the size nothing hides a fault, so they are higher than for the whole. */
const [COLOUR, SLOPE, DULL] = [80, 80, 82];

/** One channel of a picture as a grey one. */
function grey(from: Uint8Array, channel: number): Uint8Array {
	const out = new Uint8Array(from.length).fill(255);
	for (let i = 0; i < from.length; i += 4) out.fill(from[i + channel]!, i, i + 3);
	return out;
}

/** The five files of one surface, in the order of PICTURES. */
export async function small(full: Level): Promise<Uint8Array[]> {
	const half = halve(full);
	const quarter = halve(half);
	const colour = half.photo.slice();
	for (let i = 3; i < colour.length; i += 4) colour[i] = 255;
	return Promise.all([
		write(colour, half.side, COLOUR),
		write(grey(half.lean, 0), half.side, SLOPE),
		write(grey(half.lean, 1), half.side, SLOPE),
		write(grey(quarter.photo, 3), quarter.side, DULL),
		write(grey(quarter.lean, 2), quarter.side, DULL)
	]);
}

if (import.meta.main) {
	const shelf = open('grown.bin');
	const arrays: Arrays = {};
	for (const name of NAMES) {
		const files = await small(await shelf(name));
		PICTURES.forEach((p, i) => {
			arrays[`${name}.${p}`] = files[i]!;
		});
	}
	writeFileSync(FILE, pack(arrays, { names: NAMES, side: SIDE / 2 }));
	const sum = Object.values(arrays).reduce((all, a) => all + a.length, 0);
	console.log(`${NAMES.length} surfaces, ${(sum / 1e6).toFixed(2)} MB`);
}
