// Bakes the grown surfaces into one file of the same make as photos.bin, so that the city can load
// either: the same names, sizes and pictures, read by the same worker. Nothing goes in but the rows
// of numbers in engine/materials/grown/rows.
//
//   bun munich/bake/materials/grown/index.ts [name…]   names only: bakes these again, keeps the rest
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { type Arrays, pack, unpack } from '../../../city/pack';
import { grown } from '../../../engine/materials/grown';
import type { Done } from '../../../engine/materials/grown/skin';
import {
	type MaterialName,
	NAMES,
	type PictureName,
	PICTURES,
	SIDE
} from '../../../engine/materials/names';
import { halve, type Picture, toEye, write } from '../picture';

const FILE = new URL('../../../assets/materials/grown.bin', import.meta.url).pathname;
/** WebP qualities of the colour and of the measured pictures. Unlike a photograph a grown surface
 * has no camera noise to keep, so these are enough for all of them. */
const [FINE, COARSE, DULL] = [76, 62, 82];
/** Surfaces so smooth that slopes need only half the size, but all the care: at the usual quality
 * the grain of wood and the dents in copper are packed away to nothing. */
const [SMOOTH, TENDER] = [0.03, 94];
/** The same for colours that hardly change, as velvet's: their spread in the eye's scale. */
const PLAIN = 0.022;

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

function file(p: Picture, quality: number, byteOf: (v: number) => number, from = 0) {
	const rgba = new Uint8Array(p.side * p.side * 4).fill(255);
	for (let i = 0; i < p.side * p.side; i++)
		for (let c = 0; c < 3; c++) rgba[i * 4 + c] = byteOf(p.v[i * p.of + (p.of === 3 ? c : from)]!);
	return write(rgba, p.side, quality);
}

/** The five pictures of one surface as files. */
export async function pictures(done: Done): Promise<Record<PictureName, Uint8Array>> {
	const { side, colour, lean, rough, depth } = done;
	const steep = Math.sqrt(lean.reduce((sum, v) => sum + v * v, 0) / lean.length);
	const smooth = steep < SMOOTH;
	const whole: Picture = { side, of: 2, v: lean };
	const slopes = smooth ? halve(whole) : whole;
	const care = smooth ? TENDER : COARSE;
	const eye = colour.filter((_, i) => i % 3 === 1).map(toEye);
	const mean = eye.reduce((a, b) => a + b, 0) / eye.length;
	const spread = Math.sqrt(eye.reduce((a, b) => a + (b - mean) ** 2, 0) / eye.length);
	const slope = (v: number) => byte(v / 2 + 0.5);
	return {
		colour: await file({ side, of: 3, v: colour }, spread < PLAIN ? TENDER : FINE, (v) =>
			byte(toEye(v))
		),
		right: await file(slopes, care, slope, 0),
		up: await file(slopes, care, slope, 1),
		rough: await file(halve({ side, of: 1, v: rough }), DULL, byte),
		depth: await file(halve({ side, of: 1, v: depth }), COARSE, byte)
	};
}

async function bake(wanted: MaterialName[]): Promise<void> {
	const old: Arrays =
		wanted.length && existsSync(FILE)
			? unpack(new Uint8Array(readFileSync(FILE)).buffer).arrays
			: {};
	const arrays: Arrays = {};
	let sum = 0;
	for (const name of NAMES) {
		const kept = old[`${name}.colour`] && !wanted.includes(name);
		const made = kept ? undefined : await pictures(grown(name));
		const sizes = PICTURES.map((p) => {
			const bytes = made ? made[p] : (old[`${name}.${p}`] as Uint8Array);
			arrays[`${name}.${p}`] = bytes;
			return bytes.length;
		});
		sum += sizes.reduce((a, b) => a + b);
		if (made) console.log(name.padEnd(15), sizes.map((s) => `${s >> 10}`.padStart(4)).join(' '));
	}
	writeFileSync(FILE, pack(arrays, { names: NAMES, side: SIDE }));
	console.log(`${NAMES.length} surfaces, ${(sum / 1e6).toFixed(2)} MB`);
}

if (import.meta.main) await bake(process.argv.slice(2) as MaterialName[]);
