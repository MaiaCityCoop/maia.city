// What a page shows and lets one walk on before the map is there: a small picture of the ground, the
// heights, and the houses as they look from afar.
import { expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Mesh } from 'three';
import { sketch } from '../bake/sketch';
import { WORLD } from '../city/geo';
import type { HeightMeta } from '../city/height';
import { hackerLand } from '../engine/hacker/seam';
import { landOf } from '../engine/opening';
import { made } from '../engine/render/queue';
import { firstHeight } from '../engine/stream/early/height';
import { kindAt, layFirst } from '../engine/stream/early/land';
import { asset, ground } from './read';

const file = () => asset('early');
const terrain = () => asset<HeightMeta>('terrain');
const height = () => {
	const { meta, arrays } = terrain();
	return firstHeight({ meta, cm: arrays.cm as Int16Array }, file());
};

test('the ground of the first picture is a small file', () => {
	const { size } = statSync(new URL('../assets/early.bin', import.meta.url));
	expect(size).toBeLessThan(0.2e6);
});

test('it is what the map gives', () => {
	const kept = gunzipSync(readFileSync(new URL('../assets/early.bin', import.meta.url)));
	// Bake it anew if this fails: bun munich/bake/sketch.ts
	expect(Buffer.compare(gunzipSync(sketch()), kept)).toBe(0);
});

test('it knows the river, the squares, the lawns and the tracks', () => {
	const { arrays } = file();
	const at = (x: number, z: number) => kindAt(arrays, x, z);
	// The Isar below the Luitpoldbrücke, Marienplatz, the great lawn in the English Garden, and the
	// tracks before the central station.
	expect(at(1500, -600)).toBe('river');
	expect(['slabs', 'pavement']).toContain(at(-4, 6));
	expect(at(1080, -1290)).toBe('grass');
	expect(['rail', 'gravel']).toContain(at(-1980, -500));
});

/** Every so many metres over the whole of it. */
function* spots(step: number): Generator<[number, number]> {
	for (let x = WORLD.minX + 9; x < WORLD.maxX; x += step)
		for (let z = WORLD.minZ + 9; z < WORLD.maxZ; z += step) yield [x, z];
}

test('whoever walks on it is as high as on the real ground', () => {
	const [early, real] = [height(), hackerLand(landOf(ground(), true))];
	let [far, all] = [0, 0];
	for (const [x, z] of spots(13)) {
		const off = Math.abs(early(x, z) - real(x, z));
		all++;
		if (off > 0.3) far++;
		// On a bank or beside a wall eight metres are too coarse; nowhere else.
		expect([x, z, off < 6]).toEqual([x, z, true]);
	}
	expect(far / all).toBeLessThan(0.004);
});

test('its picture covers the whole city, at those heights', () => {
	const land = height();
	const mesh = made(layFirst(file(), land)).object as Mesh;
	const { position, uv } = mesh.geometry.attributes as Record<string, { array: Float32Array }>;
	mesh.geometry.computeBoundingBox();
	const { min, max } = mesh.geometry.boundingBox!;
	expect([min.x, max.x, min.z, max.z]).toEqual([WORLD.minX, WORLD.maxX, WORLD.minZ, WORLD.maxZ]);
	expect(uv!.array.every((v) => v >= 0 && v <= 1)).toBe(true);
	const at = position!.array;
	for (let i = 0; i < at.length; i += 3 * 97)
		expect(Math.abs(at[i + 1]! - land(at[i]!, at[i + 2]!))).toBeLessThan(0.3);
});
