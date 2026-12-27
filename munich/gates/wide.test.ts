// The grass of the whole map: green where a park is, none on streets, and quick enough to ask.
import { expect, test } from 'bun:test';
import { nothing, REACH } from '../engine/meadow/contract';
import { wideGreen } from '../engine/meadow/wide';
import { asset } from './read';

const { arrays } = asset('ground');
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
