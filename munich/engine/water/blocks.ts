// The stones men have laid at the river: rough blocks of limestone set close in mortar, as on the
// aprons before the bridges. One picture, made here by code, that repeats without a seam.
import type { DataTexture } from 'three';
import { dice, tiled } from './pictures';

const SIDE = 512;
/** Metres one repeat of the picture spans, and how many blocks lie side by side in it. */
export const BLOCKS = 4.1;
const ACROSS = 15;

const { floor, sin, sqrt, min } = Math;

/**
 * One block for each square of a grid, pushed about at random: x, z, how much larger than its
 * neighbours it grows, the mortar around it, how pale it is, and which way its top leans.
 */
function laid(): Float32Array {
	const roll = dice(41);
	const out = new Float32Array(ACROSS * ACROSS * 7);
	for (let i = 0; i < out.length; i += 7) {
		// Some have sunk into the mortar until only their middle shows, or nothing at all.
		const gap = 0.03 + 0.05 * roll() + (roll() < 0.2 ? 0.3 * roll() : 0);
		const at = [0.08 + 0.84 * roll(), 0.08 + 0.84 * roll()];
		out.set([...at, 0.34 * roll() ** 2, gap, roll(), roll() - 0.5, roll() - 0.5], i);
	}
	return out;
}

/** Height of the blocks over their mortar, 0 to 1, and how pale each is. */
export function masonryField(side: number): { high: Float32Array; tone: Float32Array } {
	const blocks = laid();
	const [high, tone] = [new Float32Array(side * side), new Float32Array(side * side)];
	const step = ACROSS / side;
	// A little unrest, or every edge would be drawn with a ruler.
	const wave = (n: number, m: number) =>
		Float32Array.from({ length: side }, (_, i) => n * sin(((i * m) / side) * Math.PI * 2));
	const [wide, slim, tall, flat] = [wave(3, 9), wave(3, 11), wave(1, 31), wave(1, 27)];
	const turn = Math.PI * 2;
	for (let j = 0, o = 0; j < side; j++)
		for (let i = 0; i < side; i++, o++) {
			const u = i * step + 0.05 * sin(((i * 31) / side) * turn + wide[j]!) + 0.012 * flat[j]!;
			const v = j * step + 0.05 * sin(((j * 27) / side) * turn + slim[i]!) + 0.012 * tall[i]!;
			const [c, r] = [floor(u), floor(v)];
			let first = 9;
			let second = 9;
			let mine = 0;
			let mx = 0;
			let mz = 0;
			for (let rr = r - 2; rr <= r + 2; rr++) {
				const row = ((rr + ACROSS) % ACROSS) * ACROSS;
				for (let cc = c - 2; cc <= c + 2; cc++) {
					const k = (row + ((cc + ACROSS) % ACROSS)) * 7;
					const dx = u - cc - blocks[k]!;
					const dz = v - rr - blocks[k + 1]!;
					const far = dx * dx + dz * dz;
					if (far > 4) continue;
					const off = sqrt(far) - blocks[k + 2]!;
					if (off < first) {
						second = first;
						first = off;
						mine = k;
						mx = dx;
						mz = dz;
					} else if (off < second) second = off;
				}
			}
			const inside = (second - first) / 2 - blocks[mine + 3]!;
			if (inside <= 0) continue;
			const rise = 1 - (1 - min(inside / 0.13, 1)) ** 2;
			const pale = blocks[mine + 4]!;
			const lean = blocks[mine + 5]! * mx + blocks[mine + 6]! * mz;
			high[o] = rise * (0.72 + 0.28 * pale + 0.45 * lean);
			tone[o] = pale;
		}
	return { high, tone };
}

/** Red and green are the slopes, blue how pale the block is, alpha its height over the mortar. */
export function blocks(): DataTexture {
	const n = SIDE;
	const { high, tone } = masonryField(n);
	const out = new Uint8Array(n * n * 4);
	const at = (i: number, j: number) => high[((j + n) & (n - 1)) * n + ((i + n) & (n - 1))]!;
	const byte = (v: number) => Math.min(Math.max(Math.round(v), 0), 255);
	for (let j = 0, o = 0; j < n; j++)
		for (let i = 0; i < n; i++, o++) {
			out[o * 4] = byte(128 + (at(i + 1, j) - at(i - 1, j)) * 130);
			out[o * 4 + 1] = byte(128 + (at(i, j + 1) - at(i, j - 1)) * 130);
			out[o * 4 + 2] = byte(tone[o]! * 255);
			out[o * 4 + 3] = byte(high[o]! * 215);
		}
	return tiled(out, n);
}
