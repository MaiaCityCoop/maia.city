// The grass of the whole map: green where a park is, none on streets, and quick enough to ask.
import { expect, test } from 'bun:test';
import { CORE, inBox } from '../city/geo';
import type { HeightAt } from '../city/height';
import { kindOf } from '../engine/ground/kinds';
import { nothing, REACH } from '../engine/meadow/contract';
import { lying } from '../engine/meadow/lying';
import { wideGreen } from '../engine/meadow/wide';
import { asset, ground } from './read';

const { arrays } = asset('ground');
const height = ground();
const green = wideGreen(arrays, [{ x: 1000, z: -1200, wide: 12, tall: 18 }]);
const at = (x: number, z: number) => green(x, z, nothing());
const share = (x: number, z: number, r: number) => {
	let on = 0;
	for (let i = 0; i < 400; i++)
		on += at(x + ((i % 20) / 10 - 1) * r, z + (Math.floor(i / 20) / 10 - 1) * r).edge > 0 ? 1 : 0;
	return on / 400;
};

test('the Schönfeldwiese is a meadow, Marienplatz is stone', () => {
	expect(share(900, -1150, 60)).toBeGreaterThan(0.6);
	expect(share(0, 0, 40)).toBe(0);
});

test('the border runs evenly and is told in metres', () => {
	for (let i = 0; i < 4000; i++) {
		const [x, z] = [600 + (i % 80) * 7.3, -1500 + Math.floor(i / 80) * 9.1];
		const [a, b] = [at(x, z).edge, at(x + 0.1, z).edge];
		expect(Math.abs(a)).toBeLessThanOrEqual(REACH);
		// Two borders close together may meet in a ridge, but nothing jumps.
		expect(Math.abs(a - b)).toBeLessThan(0.25);
	}
});

test('what stands there answers the same every time', () => {
	expect(at(931.3, -1177.7)).toEqual(at(931.3, -1177.7));
});

test('a frame may ask 512 times and not feel it', () => {
	const walk = (x0: number, z0: number) => {
		for (let i = 0; i < 5120; i++) at(x0 + (i % 100) * 0.5, z0 + Math.floor(i / 100) * 0.5);
	};
	walk(700, -1300);
	// The processor's own time: how busy the machine is with other things does not count.
	const start = process.cpuUsage();
	walk(900, -1300);
	const { user, system } = process.cpuUsage(start);
	expect((user + system) / 1000 / 10).toBeLessThan(6);
});

/** Share of the city's lawns whose ground, as it is drawn, hides the lowest 3 cm of every blade. */
function buried(foot: HeightAt): number {
	let [below, all] = [0, 0];
	const { index, xz, lift, kinds } = arrays as Record<string, Uint8Array | Uint16Array>;
	const pieces = arrays.pieces as Int32Array;
	for (let p = 0; p < pieces.length; p += 9) {
		const [, zone, x0, z0, size, v0, , i0, n] = pieces.subarray(p, p + 9) as unknown as number[];
		// The centre is baked twice; from near by one sees the pieces of zone 1.
		const twice = zone !== 1 && inBox(x0! + size! / 2, z0! + size! / 2, CORE);
		if (twice || kinds![p / 9] !== kindOf('grass')) continue;
		for (let i = i0!; i < i0! + n!; i += 3) {
			const [a, b, c] = [0, 1, 2].map((k) => {
				const v = v0! + index![i + k]!;
				const x = x0! + (xz![v * 2]! / 65535) * size!;
				const z = z0! + (xz![v * 2 + 1]! / 65535) * size!;
				return [x, z, height(x, z) + (lift![v]! - 128) / 100];
			}) as [number[], number[], number[]];
			const middle = [0, 1, 2].map((k) => (a[k]! + b[k]! + c[k]!) / 3) as [number, number, number];
			const wide = Math.abs((b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!));
			all += wide;
			if (middle[2] - foot(middle[0], middle[1]) > 0.03) below += wide;
		}
	}
	return below / all;
}

test('blades stand on the ground one sees, not under it', () => {
	expect(buried(height)).toBeGreaterThan(0.1);
	expect(buried(lying(arrays, height))).toBeLessThan(0.01);
});
