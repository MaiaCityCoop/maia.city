// The shape of the ground at the lake: a coarse grid of the real land, and over it what a bank
// does within a few metres of the water, which no map knows.
export type Land = {
	box: { minX: number; minZ: number };
	step: number;
	cols: number;
	rows: number;
	dm: number[];
};

export const smooth = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const hash = (x: number, z: number): number => {
	const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
	return v - Math.floor(v);
};
/** Soft lumps in 0..1, one metre from lump to lump. */
export function lumps(x: number, z: number): number {
	const [i, j] = [Math.floor(x), Math.floor(z)];
	const [f, g] = [x - i, z - j];
	const [u, v] = [f * f * (3 - 2 * f), g * g * (3 - 2 * g)];
	return (
		(hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) +
		(hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
	);
}

/** Metres over the lake, from the coarse grid. */
export function landAt({ box, step, cols, rows, dm }: Land, x: number, z: number): number {
	const u = Math.min(Math.max((x - box.minX) / step, 0), cols - 1.001);
	const v = Math.min(Math.max((z - box.minZ) / step, 0), rows - 1.001);
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const [f, g] = [smooth(0, 1, u - i), smooth(0, 1, v - j)];
	const at = (c: number, r: number) => dm[r * cols + c]! / 10;
	return (
		(at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) +
		(at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
	);
}

/** How flat the bank lies at a place: 0 a small step down to the water, 1 a beach. */
export const beach = (x: number, z: number): number =>
	smooth(0.52, 0.74, lumps(x / 17 + 3.1, z / 17 + 8.4));

/** Metres over the water at `off` metres from it on land. */
export function bankAt(x: number, z: number, off: number): number {
	const flat = beach(x, z);
	const step = 0.1 + 0.32 * smooth(0, 0.9, off) + 0.12 * smooth(0.9, 5, off);
	const slope = 0.05 * Math.min(off, 1) + 0.5 * smooth(0.4, 6.5, off);
	const rough = (lumps(x * 1.7, z * 1.7) - 0.5) * 0.1 * smooth(0.1, 1.2, off);
	const high = step * (1 - flat) + slope * flat + rough + (lumps(x / 3, z / 3) - 0.5) * 0.12;
	// However lumpy, land is over the water.
	return Math.max(high, 0.012 + 0.05 * Math.min(off, 1));
}

/** Metres of water at `off` metres from the bank, to the bed. */
export function depthAt(x: number, z: number, off: number, deepest: number): number {
	const flat = beach(x, z);
	const edge = 0.28 * smooth(0, 0.7, off) * (1 - flat) + 0.02 * Math.min(off, 1);
	const slope = deepest * (1 - Math.exp(-Math.max(off - 0.4, 0) / (7 + 4 * flat)));
	return edge + slope * (0.94 + 0.12 * lumps(x / 5, z / 5));
}
