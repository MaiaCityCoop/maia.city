// Makes the ruler for the city's grown surfaces out of photographs: reads the originals, takes out
// their light, brings them to size and colour, and packs them into one file in the bake's cache.
//
//   bun munich/bake/materials/index.ts [name…]   names only: bakes these again, keeps the rest
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pack, unpack, type Arrays } from '../../city/pack';
import {
	lookOf,
	NAMES,
	PICTURES,
	SIDE,
	type MaterialName,
	type PictureName
} from '../../engine/materials/names';
import { GROWN } from './grow';
import { origins } from './origins';
import { halve, toEye, write, type Picture } from './picture';
import { FILE, QUALITY, RECIPES } from './recipes';
import { levelled, raw, righted, treated, turned, type Skin } from './treat';

const HOME = new URL('../../assets/materials/', import.meta.url).pathname;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

async function skin(name: MaterialName): Promise<Skin> {
	const recipe = RECIPES[name];
	const photo = await raw(recipe.from);
	if (recipe.fallen) photo.lean = righted(photo.lean);
	const upright = recipe.turned ? turned(photo) : photo;
	const whole = recipe.grown ? await GROWN[recipe.grown](upright) : upright;
	const joints = recipe.courses ?? recipe.boards;
	const even = joints ? levelled(whole, joints, !recipe.courses) : whole;
	return treated(even, recipe, lookOf(name));
}

/** One picture for the colour and one grey one for each measured map; side by side in one file the
 * packing would smear them into each other at their edges. */
async function pictures(name: MaterialName, s: Skin): Promise<[string, Uint8Array][]> {
	const [fine, coarse, half] = QUALITY[name] ?? [76, 60];
	const file = (p: Picture, quality: number, byteOf: (v: number[]) => number[]) => {
		const rgba = new Uint8Array(p.side * p.side * 4).fill(255);
		for (let i = 0; i < p.side * p.side; i++)
			rgba.set(byteOf([...p.v.subarray(i * p.of, (i + 1) * p.of)]), i * 4);
		return write(rgba, p.side, quality);
	};
	const grey = (v: number) => [v, v, v].map(byte);
	const small = half ? halve : (p: Picture) => p;
	const made: Record<PictureName, Promise<Uint8Array>> = {
		colour: file(s.colour, fine, (v) => v.map((c) => byte(toEye(c)))),
		right: file(small(s.lean), coarse, ([right]) => grey(right! / 2 + 0.5)),
		up: file(small(s.lean), coarse, ([, up]) => grey(up! / 2 + 0.5)),
		rough: file(small(s.rough), coarse, ([v]) => grey(v!)),
		depth: file(halve(s.height), coarse, ([v]) => grey(v!))
	};
	return Promise.all(
		PICTURES.map(async (p) => [`${name}.${p}`, await made[p]] as [string, Uint8Array])
	);
}

const wanted = process.argv.slice(2) as MaterialName[];
const old: Arrays =
	wanted.length && existsSync(FILE) ? unpack(new Uint8Array(readFileSync(FILE)).buffer).arrays : {};
const arrays: Arrays = {};
let sum = 0;
for (const name of NAMES) {
	const kept = old[`${name}.colour`] && !wanted.includes(name);
	const files = kept
		? PICTURES.map((p) => [`${name}.${p}`, old[`${name}.${p}`]!] as const)
		: await pictures(name, await skin(name));
	Object.assign(arrays, Object.fromEntries(files));
	const sizes = files.map(([, f]) => f.length);
	sum += sizes.reduce((a, b) => a + b);
	if (!kept)
		console.log(name.padEnd(15), sizes.map((s) => `${s >> 10}`.padStart(4)).join(' '), 'kB');
}
writeFileSync(FILE, pack(arrays, { names: NAMES, side: SIDE }));
writeFileSync(`${HOME}ORIGINS.md`, origins());
console.log(`${NAMES.length} materials, ${(sum / 1e6).toFixed(2)} MB`);
