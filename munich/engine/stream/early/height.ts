// How high one stands before the map is there. The baked heights come with the page (terrain.bin);
// where a place brings ground of its own, the park round a lake or the terraces of the Oktoberfest,
// its hills are known only to the code of that place, and that comes much later. So the bake asks
// that code (bake/sketch.ts), and what it says lies in the first file, every eight metres.
import { WORLD } from '../../../city/geo';
import { type HeightAt, heightField, type HeightMeta } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { hackerLand } from '../../hacker/seam';
import { bridged } from '../../riverside/decks';

/** Metres between two numbers, and metres of one step of them. */
export const APART = 8;
const FINE = 0.05;
export const COLS = (WORLD.maxX - WORLD.minX) / APART + 1;
export const ROWS = (WORLD.maxZ - WORLD.minZ) / APART + 1;

type Early = { arrays: Arrays };
type Terrain = { meta: HeightMeta; cm: Int16Array };

/** For the bake: how much higher `to` lies than `from`, everywhere. */
export function liftOf(from: HeightAt, to: HeightAt): Int16Array {
	const out = new Int16Array(COLS * ROWS);
	for (let j = 0, i = 0; j < ROWS; j++)
		for (let k = 0; k < COLS; k++, i++) {
			const [x, z] = [WORLD.minX + k * APART, WORLD.minZ + j * APART];
			out[i] = Math.round((to(x, z) - from(x, z)) / FINE);
		}
	return out;
}

/** The land with its bridges, as everybody who moves asks for it. */
export function firstHeight({ meta, cm }: Terrain, { arrays }: Early): HeightAt {
	const plain = heightField(meta, cm);
	const lift = arrays.lift as Int16Array;
	const raised: HeightAt = (x, z) => {
		const u = Math.min(Math.max((x - WORLD.minX) / APART, 0), COLS - 1.001);
		const v = Math.min(Math.max((z - WORLD.minZ) / APART, 0), ROWS - 1.001);
		const [i, j] = [Math.floor(u), Math.floor(v)];
		const [fu, fv, k] = [u - i, v - j, j * COLS + i];
		const [a, b, c, d] = [lift[k]!, lift[k + 1]!, lift[k + COLS]!, lift[k + COLS + 1]!];
		const up =
			a || b || c || d ? (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv : 0;
		return plain(x, z) + up * FINE;
	};
	return hackerLand(bridged(raised));
}
