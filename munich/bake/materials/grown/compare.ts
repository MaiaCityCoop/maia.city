// Lays grown surfaces beside the photographs they are measured by, in the same low sun, and says
// where their numbers part.
//
//   bun munich/bake/materials/grown/compare.ts <out.jpg> <photos.bin> [crop] <name…>
//   left the photograph, right the grown one; `crop` shows a quarter of each at full size
import { PhotonImage } from '@cf-wasm/photon/node';
import { grow } from '../../../engine/materials/grown';
import { lookOf, type MaterialName, NAMES, SIDE } from '../../../engine/materials/names';
import type { Level } from '../../../engine/materials/squeeze';
import { faults, TARGETS } from './limits';
import { measured, type Numbers } from './measure';
import { open } from './read';

const SUN = [-0.55, 0.5, 0.67] as const;
/** The surface as it looks in a low sun from the upper left, half a texel per pixel or one. */
function lit({ side, photo, lean }: Level, wide: number, from: number): Uint8Array {
	const span = from ? wide : side;
	const every = span / wide;
	const out = new Uint8Array(wide * wide * 3);
	for (let y = 0; y < wide; y++)
		for (let x = 0; x < wide; x++) {
			const sum = [0, 0, 0];
			for (let dy = 0; dy < every; dy++)
				for (let dx = 0; dx < every; dx++) {
					const i = ((y * every + dy + from) * side + x * every + dx + from) * 4;
					const [nx, ny] = [lean[i]! / 127.5 - 1, lean[i + 1]! / 127.5 - 1];
					const up = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
					const sun = Math.max(0, nx * SUN[0] + ny * SUN[1] + up * SUN[2]);
					const light = 0.35 + (0.65 * sun) / SUN[2];
					for (let c = 0; c < 3; c++) sum[c]! += (photo[i + c]! / 255) ** 2.2 * light;
				}
			for (let c = 0; c < 3; c++)
				out[(y * wide + x) * 3 + c] = Math.min(255, (sum[c]! / every ** 2) ** (1 / 2.2) * 255);
		}
	return out;
}

const WIDE = 512;
export async function compare(out: string, file: string, names: MaterialName[], crop: boolean) {
	const shelf = open(file);
	const columns = names.length > 1 ? 2 : 1;
	const [w, h] = [WIDE * 2 * columns, WIDE * Math.ceil(names.length / columns)];
	const sheet = new Uint8Array(w * h * 4).fill(255);
	for (const [n, name] of names.entries()) {
		const start = process.cpuUsage();
		const made = grow(name, SIDE);
		console.log(`${name}, grown in ${Math.round(process.cpuUsage(start).user / 1000)} ms`);
		const [is, should] = [measured(made, lookOf(name).metres), TARGETS[name]];
		for (const fault of faults(name, is)) console.log(`  FAULT ${fault}`);
		for (const key of Object.keys(should) as (keyof Numbers)[])
			console.log(
				`  ${key.padEnd(7)}${JSON.stringify(should[key])}\n         ${JSON.stringify(is[key])}`
			);
		for (const [k, level] of [await shelf(name), made].entries()) {
			const pixels = lit(level, WIDE, crop ? 180 : 0);
			const left = ((n % columns) * 2 + k) * WIDE;
			const top = Math.floor(n / columns) * WIDE;
			for (let y = 0; y < WIDE; y++)
				for (let x = 0; x < WIDE - 3; x++) {
					const [i, o] = [(y * WIDE + x) * 3, ((top + y) * w + left + x) * 4];
					for (let c = 0; c < 3; c++) sheet[o + c] = pixels[i + c]!;
				}
		}
	}
	const image = new PhotonImage(sheet, w, h);
	await Bun.write(out, await new Bun.Image(image.get_bytes()).jpeg({ quality: 90 }).bytes());
	image.free();
}

/** Measures every photograph anew. */
async function targets(file: string): Promise<void> {
	const shelf = open(file);
	const all: Record<string, Numbers> = {};
	for (const name of NAMES) all[name] = measured(await shelf(name), lookOf(name).metres);
	console.log(JSON.stringify(all));
}

if (import.meta.main) {
	const [out, file, ...rest] = process.argv.slice(2);
	if (!out || !file) throw new Error('say which: <out.jpg | targets> <photos.bin> [crop] <name…>');
	const names = rest.filter((n) => n !== 'crop') as MaterialName[];
	if (out === 'targets') await targets(file);
	else await compare(out, file, names, rest.includes('crop'));
}
