// Brings everybody of a hall together: who they are, how they move, what they wear and hold, and
// the few things that draw them. Each step is short enough for a frame that has other work.
import type { DataTexture, IUniform } from 'three';
import type { Inner } from '..';
import { table } from '../../../people/library';
import { WAYS_WIDTH } from '../../../people/people-glsl';
import { met } from '../../visit/swerve';
import { Bodies } from './bodies';
import { openChest } from './chest';
import { poses, ROWS, WIDTH } from './clips';
import { FarGuests } from './far';
import { Food } from './food';
import { Glasses } from './glasses';
import { momentsOf, takePictures } from './pictures';
import { rowsOf, soulsOf } from './who';

/** A list of numbers as a table of one line. */
function lineOf(values: Float32Array): DataTexture {
	const four = new Float32Array(values.length * 4);
	values.forEach((v, i) => {
		four[i * 4] = v;
	});
	return table(four, values.length, 1);
}

export type Gathered = ReturnType<typeof gather> extends Generator<void, infer T> ? T : never;

export function* gather({ hall, light, renderer, place }: Inner) {
	const chest = yield* openChest();
	yield;
	const { souls, ways } = yield* soulsOf(hall, place);
	yield;
	const { data, wide, high } = rowsOf(souls);
	const lines = Math.max(Math.ceil(ways.at.length / 4 / WAYS_WIDTH), 1);
	const at = new Float32Array(WAYS_WIDTH * lines * 4);
	at.set(ways.at);
	yield;
	const moves = yield* poses();
	const moments = momentsOf(moves);
	const n = souls.length;
	const tables = {
		uPeople: table(data, wide, high),
		uWays: table(at, WAYS_WIDTH, lines),
		uPoses: table(moves, WIDTH, ROWS),
		uMoments: lineOf(moments),
		/** What everybody does; written anew all the time. */
		uNow: table(new Float32Array(256 * Math.ceil(n / 256) * 4), 256, Math.ceil(n / 256))
	};
	const clock = { value: 0 };
	const merry = { value: 0 };
	const uniforms: Record<string, IUniform> = { uClock: clock, uMerry: merry, uMet: met };
	uniforms.uLibrary = { value: chest.texture };
	for (const [name, value] of Object.entries(tables)) uniforms[name] = { value };
	yield;
	const known = { uLibrary: uniforms.uLibrary, uPoses: uniforms.uPoses! };
	// A phone gets by with half the size.
	const sharp = renderer.capabilities.maxTextureSize > 8192 ? 1 : 0.5;
	const pictures = takePictures(renderer, chest, known, sharp);
	yield;
	const outfits = yield* Bodies.outfits(souls, chest);
	const bodies = new Bodies(outfits, chest, uniforms, light);
	yield;
	const glasses = new Glasses(uniforms, light, n + 1200);
	yield;
	const far = new FarGuests(n, pictures, uniforms, light);
	const food = new Food(hall, light);
	const kept = [bodies, glasses, far, food, pictures, ...Object.values(tables)];
	const { uNow: now, uWays: map } = tables;
	return { hall, place, souls, ways: at, map, clock, merry, now, bodies, glasses, far, food, kept };
}
