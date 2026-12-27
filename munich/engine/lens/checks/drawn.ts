// Checks on pictures the lens has really drawn, each small and known to the last pixel. They need a
// browser and are left out where there is none. Each of them failed on the lens as it was at 23:34.
import { expect } from 'bun:test';
import { measured } from './pictures';

type Numbers = Awaited<ReturnType<typeof measured>>;
let once: Promise<Numbers> | undefined;
/** One browser for all of them. */
const numbers = () => (once ??= measured());

export const DRAWN: [name: string, check: () => Promise<void>][] = [
	[
		'rain falls before a street that is out of focus, and is not blurred with it',
		async () => {
			const { rain, said } = await numbers();
			expect(said).toEqual([]);
			// Drawn by the sky and then blurred as if it were a house, not one streak is left.
			expect(rain.early).toBeLessThan(0.001);
			expect(rain.late).toBeGreaterThan(0.01);
			// Before a sky as grey as itself it still shows: past something near, and with the street
			// in focus. As it was at 02:05 both were about half a pixel in a hundred.
			expect(rain.near).toBeGreaterThan(0.02);
			expect(rain.distant).toBeGreaterThan(0.03);
		}
	],
	[
		'a lamp of three by three cells becomes a round disc',
		async () => {
			for (const { area, middle } of (await numbers()).lamps) {
				expect(Math.abs(area / (Math.PI * 30 ** 2) - 1)).toBeLessThan(0.1);
				expect(middle).toBeGreaterThan(20);
			}
		}
	],
	[
		'an open shutter draws a line out evenly, without a pattern',
		async () => {
			const { line } = await numbers();
			// Every row alike: nothing that comes again after four pixels, up or down.
			for (const row of line)
				row.forEach((v, x) => expect(Math.abs(v - line[0]![x]!)).toBeLessThan(0.004));
			const [row] = line;
			const lit = row!.flatMap((v, x) => (v > 0.3 ? [x] : []));
			// 1 m aside at 10 m, 30 degrees over 144 pixels: 26.9, of which the limit leaves 12.8.
			expect(lit.length).toBeWithin(12, 16);
			const inner = row!.slice(lit[0]! + 2, lit.at(-1)! - 1);
			expect(Math.max(...inner) / Math.min(...inner)).toBeLessThan(1.25);
			// And no light is lost or won: one pixel of 8.
			expect(row!.reduce((n, v) => n + v, 0)).toBeCloseTo(8, 1);
		}
	],
	[
		'the shine round a lamp is there in focus, not over its disc, and goes out with the lamp',
		async () => {
			const { plain, focused, blurred, off } = (await numbers()).shine;
			expect(plain.shine).toBeGreaterThan(1);
			expect(plain.pool).toBeGreaterThan(1);
			expect(focused.shine).toBeCloseTo(plain.shine, 3);
			// Out of focus only the shine leaves; the lamp still lights the wall.
			expect(blurred.shine).toBeLessThan(plain.shine * 0.01);
			expect(blurred.pool).toBeCloseTo(plain.pool, 3);
			expect(off.shine).toBeLessThan(plain.shine * 0.01);
			expect(Math.abs(off.pool)).toBeLessThan(plain.pool * 0.01);
		}
	],
	[
		'a pixel that is no number stays alone',
		async () => {
			const { lost, least } = (await numbers()).broken;
			expect(lost).toBe(0);
			expect(least).toBeGreaterThan(0.2);
		}
	]
];
