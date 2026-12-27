// The pattern of foam: a lace of bubbles with holes of every size, that repeats without a seam.
// Its values are spread evenly from 0 to 255, so "all above 200" is always the same share of the
// water, and a shader can ask for as much foam as it wants.

const TURN = Math.PI * 2;
const chance = (i: number, j: number, salt: number) => {
	const v = Math.sin(i * 127.1 + j * 311.7 + salt * 74.7) * 43758.5453;
	return v - Math.floor(v);
};

/** Tells how near a place is to the seam between two bubbles, 0..1, with `n` bubbles to a side. */
function seams(n: number): (u: number, v: number) => number {
	// Every bubble's middle, with one more row all round that repeats the far side.
	const m = n + 2;
	const mid = new Float32Array(m * m * 2);
	for (let b = 0; b < m; b++)
		for (let a = 0; a < m; a++) {
			const [i, j] = [(a - 1 + n) % n, (b - 1 + n) % n];
			mid[(b * m + a) * 2] = a - 1 + 0.1 + 0.8 * chance(i, j, n);
			mid[(b * m + a) * 2 + 1] = b - 1 + 0.1 + 0.8 * chance(i, j, n + 1);
		}
	return (u, v) => {
		const x = (u - Math.floor(u)) * n;
		const y = (v - Math.floor(v)) * n;
		const at = Math.floor(y) * m + Math.floor(x);
		let first = 9;
		let second = 9;
		for (let j = 0; j < 3; j++)
			for (let i = 0; i < 3; i++) {
				const o = (at + j * m + i) * 2;
				const dx = mid[o]! - x;
				const dy = mid[o + 1]! - y;
				const off = dx * dx + dy * dy;
				if (off < first) {
					second = first;
					first = off;
				} else if (off < second) second = off;
			}
		return 1 - Math.min((Math.sqrt(second) - Math.sqrt(first)) * 1.5, 1);
	};
}

export function lace(side: number): Uint8Array {
	const value = new Float32Array(side * side);
	const [large, middling, small] = [seams(7), seams(17), seams(41)];
	for (let j = 0, o = 0; j < side; j++)
		for (let i = 0; i < side; i++, o++) {
			const [u, v] = [i / side, j / side];
			// Currents pull the bubbles out of shape.
			const a = u + 0.022 * Math.sin(TURN * (2 * v + u)) + 0.008 * Math.sin(TURN * (7 * v - 2 * u));
			const b = v + 0.022 * Math.sin(TURN * (3 * u - v)) + 0.008 * Math.sin(TURN * (6 * u + v));
			const clump = Math.sin(TURN * (a + 2 * b)) * Math.sin(TURN * (2 * a - b) + 1.3);
			value[o] = 0.4 * large(a, b) + 0.3 * middling(a, b) + 0.2 * small(a, b) + 0.13 * clump;
		}
	// Counting how many lie below each value is as good as sorting them, and much quicker.
	const STEPS = 4096;
	const below = new Uint32Array(STEPS + 1);
	const step = (v: number) =>
		Math.min(Math.max(Math.floor(((v + 0.2) / 1.3) * STEPS), 0), STEPS - 1);
	for (const v of value) below[step(v) + 1]!++;
	for (let k = 1; k <= STEPS; k++) below[k]! += below[k - 1]!;
	const out = Uint8Array.from(value, (v) => (below[step(v)]! / value.length) * 256);
	return out;
}
