// The river of a small city: only the squares of water around the place where the page opens. Farther
// away lies the water the map itself paints on the ground; whoever goes there opens the page anew.
import type { Arrays } from '../../city/pack';
import { CELLS, NAMES, TILE, type WaterMeta } from './file';

type File = { meta: unknown; arrays: Arrays };
type Eye = { x: number; z: number };

/** Keeps the squares that reach within so many metres of the eye, and lets go of the others. */
export function cutWater({ meta, arrays }: File, eye: Eye, reach: number): void {
	const { minX, minZ, wide } = meta as WaterMeta;
	const tiles = arrays.tiles as Uint16Array;
	const near: number[] = [];
	tiles.forEach((t, slot) => {
		const x = minX + ((t % wide) + 0.5) * TILE;
		const z = minZ + (Math.floor(t / wide) + 0.5) * TILE;
		if (Math.hypot(x - eye.x, z - eye.z) < reach + TILE) near.push(slot);
	});
	if (near.length === tiles.length) return;
	// Without any square there would be no picture to send to the card.
	if (!near.length) near.push(0);
	arrays.tiles = Uint16Array.from(near, (slot) => tiles[slot]!);
	const kept = new Set(near);
	for (const name of NAMES) {
		const steps = arrays[name] as Int16Array;
		const out = new Int16Array(near.length * CELLS);
		// A value is told as the step from the one before it, across the squares that go as well.
		let [value, last, at] = [0, 0, 0];
		for (let slot = 0; slot < tiles.length; slot++) {
			const stays = kept.has(slot);
			for (let i = slot * CELLS; i < (slot + 1) * CELLS; i++) {
				value += steps[i]!;
				if (!stays) continue;
				out[at++] = value - last;
				last = value;
			}
		}
		arrays[name] = out;
	}
}

/** Answers for everything beyond: there the water is neither drawn, nor cut out of the ground. */
export const beyond = (eye: Eye, reach: number) => ({
	holds: (x: number, z: number): boolean => Math.hypot(x - eye.x, z - eye.z) > reach,
	waterAt: () => null
});
