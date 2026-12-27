// Noise that repeats without a seam, from whole numbers and so the same on every machine: smooth
// hills between the points of a lattice, and billows around one random point per cell.

/** An even spread of whole numbers from three whole numbers. */
export function hash(x: number, y: number, z: number, seed: number): number {
	let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 58);
	h = Math.imul(h ^ (h >>> 13) ^ Math.imul(seed, 1274126177), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return (h ^ (h >>> 13)) >>> 0;
}

const wrap = (v: number, n: number) => ((v % n) + n) % n;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One of the twelve directions to the middle of a cube's edges, times the way there. */
function grad(h: number, x: number, y: number, z: number): number {
	const k = h % 12;
	const u = k < 8 ? x : y;
	const v = k < 4 ? y : k === 8 || k === 11 ? x : z;
	return (h & 16 ? u : -u) + (h & 32 ? v : -v);
}

/** Perlin noise that repeats after `n` cells, about -1..1; its random directions are made once. */
export class Lattice {
	private at: Uint8Array;
	constructor(
		readonly n: number,
		seed: number
	) {
		this.at = new Uint8Array(n * n * n);
		for (let k = 0, p = 0; k < n; k++)
			for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.at[p++] = hash(i, j, k, seed);
	}

	/** x, y and z run from 0 to 1 over the whole pattern. */
	noise(x: number, y: number, z: number): number {
		const { n, at } = this;
		const px = x * n;
		const py = y * n;
		const pz = z * n;
		const i = Math.floor(px);
		const j = Math.floor(py);
		const k = Math.floor(pz);
		const a = px - i;
		const b = py - j;
		const c = pz - k;
		const u = fade(a);
		const v = fade(b);
		const i0 = wrap(i, n);
		const i1 = i0 + 1 === n ? 0 : i0 + 1;
		const j0 = wrap(j, n) * n;
		const j1 = j0 + n === n * n ? 0 : j0 + n;
		const k0 = wrap(k, n) * n * n;
		const k1 = k0 + n * n === n * n * n ? 0 : k0 + n * n;
		const low = mix(
			mix(grad(at[k0 + j0 + i0]!, a, b, c), grad(at[k0 + j0 + i1]!, a - 1, b, c), u),
			mix(grad(at[k0 + j1 + i0]!, a, b - 1, c), grad(at[k0 + j1 + i1]!, a - 1, b - 1, c), u),
			v
		);
		const high = mix(
			mix(grad(at[k1 + j0 + i0]!, a, b, c - 1), grad(at[k1 + j0 + i1]!, a - 1, b, c - 1), u),
			mix(
				grad(at[k1 + j1 + i0]!, a, b - 1, c - 1),
				grad(at[k1 + j1 + i1]!, a - 1, b - 1, c - 1),
				u
			),
			v
		);
		return mix(low, high, fade(c));
	}
}

/** One random point per cell, as offsets: made once, so that looking for the nearest is cheap. */
export class Cells {
	private at: Float32Array;
	constructor(
		readonly n: number,
		readonly flat: boolean,
		seed: number
	) {
		const deep = flat ? 1 : n;
		this.at = new Float32Array(n * n * deep * 3);
		for (let k = 0, p = 0; k < deep; k++)
			for (let j = 0; j < n; j++)
				for (let i = 0; i < n; i++)
					for (let c = 0; c < 3; c++) this.at[p++] = hash(i, j, k, seed + c * 17) / 4294967296;
	}

	/** 1 at a cell's point, falling to 0 a cell away from every point: a billow. */
	billow(x: number, y: number, z: number): number {
		const { n, at, flat } = this;
		const px = x * n;
		const py = y * n;
		const pz = z * n;
		const i = Math.floor(px);
		const j = Math.floor(py);
		const k = flat ? 0 : Math.floor(pz);
		const deep = flat ? 0 : 1;
		let best = 1;
		for (let c = -deep; c <= deep; c++) {
			const slab = flat ? 0 : wrap(k + c, n) * n;
			for (let b = -1; b <= 1; b++) {
				const row = (slab + wrap(j + b, n)) * n;
				for (let a = -1; a <= 1; a++) {
					const cell = (row + wrap(i + a, n)) * 3;
					const dx = i + a + at[cell]! - px;
					const dy = j + b + at[cell + 1]! - py;
					const dz = flat ? 0 : k + c + at[cell + 2]! - pz;
					const d = dx * dx + dy * dy + dz * dz;
					if (d < best) best = d;
				}
			}
		}
		return 1 - Math.sqrt(best);
	}
}
