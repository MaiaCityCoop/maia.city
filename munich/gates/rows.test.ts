// A lawn has no rows. A small picture that repeats every hand's breadth draws them, and one sees
// them from ten metres on; so each spot is compared with the one a repeat further on.
import { expect, test } from 'bun:test';
import { APART_GLSL, apart, SECOND } from '../engine/meadow/apart';
import { patches, SIDE } from '../engine/meadow/noise';
import { SWARD_GLSL } from '../engine/meadow/sward';

const all = patches();
const wrap = (n: number) => ((n % SIDE) + SIDE) % SIDE;
const read = (u: number, v: number, channel: 0 | 1 | 2 | 3) =>
	all[(wrap(Math.floor(v * SIDE)) * SIDE + wrap(Math.floor(u * SIDE))) * 4 + channel]! / 255;

/** How alike a lawn is to itself after a step: 1 the same, 0 nothing in common. */
function alike(at: (x: number, z: number) => number, dx: number, dz: number): number {
	let [ab, aa, a, b, bb, n] = [0, 0, 0, 0, 0, 0];
	for (let i = 0; i < 6000; i++) {
		const [x, z] = [(i * 0.7548) % 40, (i * 0.5698 * 1.7) % 40];
		const [p, q] = [at(x, z), at(x + dx, z + dz)];
		[ab, aa, bb, a, b, n] = [ab + p * q, aa + p * p, bb + q * q, a + p, b + q, n + 1];
	}
	return (ab / n - (a * b) / n ** 2) / Math.sqrt((aa / n - (a / n) ** 2) * (bb / n - (b / n) ** 2));
}

test('one picture alone draws rows, and this sees them', () => {
	expect(alike((x, z) => read(x / 0.46, z / 0.46, 1), 0.46, 0)).toBeGreaterThan(0.95);
});

test.each([0.46, 1.9])('bunches read at %d metres do not come back in rows', (size) => {
	const lawn = (x: number, z: number) => apart(read, x, z, size, 1);
	const far = size * SECOND.wider;
	const [c, s] = SECOND.turn;
	for (const k of [1, 2, 3]) {
		expect(alike(lawn, size * k, 0)).toBeLessThan(0.45);
		expect(alike(lawn, 0, size * k)).toBeLessThan(0.45);
		expect(alike(lawn, c * far * k, -s * far * k)).toBeLessThan(0.45);
	}
});

test('and the lawn reads them that way', () => {
	expect(SWARD_GLSL).toContain(APART_GLSL.trim());
	expect(SWARD_GLSL).toContain('patchApart(');
});
