// Thin snow is held to what one sees of it in photographs: from the air an even veil with broad
// lighter and darker places, close by grains of it between the blades, and never spots like a
// soldier's jacket.
import { expect, test } from 'bun:test';
import { snowLies } from '../engine/snow';

const grain = (x: number, z: number) => {
	const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
	return v - Math.floor(v);
};
const noise = (x: number, z: number) => {
	const [i, j] = [Math.floor(x), Math.floor(z)];
	const [u, v] = [x - i, z - j].map((f) => f * f * (3 - 2 * f)) as [number, number];
	const row = (k: number) => grain(i, k) * (1 - u) + grain(i + 1, k) * u;
	return row(j) * (1 - v) + row(j + 1) * v;
};

/** Mean, spread, and how much the white changes over a metre and a half. */
function seen(px: number, snow: number) {
	let [sum, square, step, n] = [0, 0, 0, 0];
	for (let x = 0; x < 400; x += 7.3)
		for (let z = 0; z < 400; z += 7.1) {
			const here = snowLies(noise, x, z, px, snow);
			sum += here;
			square += here * here;
			step += Math.abs(here - snowLies(noise, x + 1.5, z, px, snow));
			n++;
		}
	const mean = sum / n;
	return { mean, spread: Math.sqrt(square / n - mean * mean), step: step / n };
}

test('a clear winter day has about half the lawns white', () => {
	for (const px of [0.002, 0.05, 0.5]) {
		const { mean } = seen(px, 0.25);
		expect(mean).toBeGreaterThan(0.45);
		expect(mean).toBeLessThan(0.75);
	}
});

test('from the air it is a veil with broad places, not spots', () => {
	const { spread, step } = seen(0.5, 0.25);
	expect(spread).toBeGreaterThan(0.05);
	expect(spread).toBeLessThan(0.22);
	expect(step).toBeLessThan(0.05);
});

test('at your feet it is grains between the blades', () => {
	expect(seen(0.002, 0.25).step).toBeGreaterThan(0.1);
});

test('no snow leaves nothing white, and a snowfall leaves nothing else', () => {
	expect(seen(0.01, 0).mean).toBe(0);
	expect(seen(0.01, 1).mean).toBeGreaterThan(0.97);
	expect(seen(0.5, 1).mean).toBeGreaterThan(0.97);
});
