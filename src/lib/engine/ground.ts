// What carries somebody who walks through a world: the upper sides of the parts that a world names
// as its ground, found by where they lie.
import type { Standing } from './scene';

/** One part as it grew, and how it stands. */
export type Carrying = { corners: Float32Array; faces: Uint32Array; how: Standing };

/** How far up one step leads, in metres. */
const STEP = 0.35;
/** The side of a cell of the map. */
const CELL = 0.5;
/** How much of its own height a side must face up by, to be stood on. */
const LEVEL = 0.6;
const keyOf = (i: number, k: number) => `${i},${k}`;
const cell = (n: number) => Math.floor(n / CELL);

export class Ground {
	/** Three corners each: x, y, z, nine numbers in all. */
	readonly #sides: number[] = [];
	readonly #map = new Map<string, number[]>();

	constructor(parts: readonly Carrying[]) {
		for (const part of parts) this.#take(part);
	}
	#take({ corners, faces, how }: Carrying) {
		const { place, turn = 0, size = 1 } = how;
		const [s, c] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
		const at = (n: number) => {
			const [x, y, z] = [corners[n * 8], corners[n * 8 + 1], corners[n * 8 + 2]];
			return [
				place[0] + (x * c + z * s) * size,
				place[1] + y * size,
				place[2] + (z * c - x * s) * size
			];
		};
		for (let i = 0; i < faces.length; i += 3) {
			const [p, q, r] = [at(faces[i]), at(faces[i + 1]), at(faces[i + 2])];
			// Which way a side faces its normals say: a program need not wind its corners one way.
			const up = [0, 1, 2].reduce((n, k) => n + corners[faces[i + k] * 8 + 4], 0) / 3;
			if (up > LEVEL) this.#put([...p, ...q, ...r]);
		}
	}
	#put(side: number[]) {
		const n = this.#sides.length;
		this.#sides.push(...side);
		const [xs, zs] = [0, 2].map((k) => [side[k], side[k + 3], side[k + 6]]);
		for (let i = cell(Math.min(...xs)); i <= cell(Math.max(...xs)); i++)
			for (let k = cell(Math.min(...zs)); k <= cell(Math.max(...zs)); k++) {
				const key = keyOf(i, k);
				const there = this.#map.get(key);
				if (there) there.push(n);
				else this.#map.set(key, [n]);
			}
	}
	/** How high the ground is for feet at this height: the highest that one step leads to. */
	under(x: number, z: number, feet: number): number | null {
		let best: number | null = null;
		for (const n of this.#map.get(keyOf(cell(x), cell(z))) ?? []) {
			const y = this.#height(n, x, z);
			if (y !== null && y <= feet + STEP && (best === null || y > best)) best = y;
		}
		return best;
	}
	#height(n: number, x: number, z: number): number | null {
		const [ax, ay, az, bx, by, bz, cx, cy, cz] = this.#sides.slice(n, n + 9);
		const whole = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
		const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / whole;
		const b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / whole;
		const c = 1 - a - b;
		if (Math.min(a, b, c) < -1e-4) return null;
		return a * ay + b * by + c * cy;
	}
}

type Named = { key: string; how: Standing };
/** The parts that carry, kept as they grew: by the asset they are of and their name. */
export class Carriers {
	#grown = new Map<string, Omit<Carrying, 'how'> | null>();
	want(all: readonly Named[]) {
		for (const { key } of all) if (!this.#grown.has(key)) this.#grown.set(key, null);
	}
	/** Which parts of an asset are wanted: one that grew without them grows again. */
	of(asset: string) {
		return [...this.#grown.keys()].filter((key) => key.startsWith(`${asset} `));
	}
	grew(key: string, { corners, faces }: Omit<Carrying, 'how'>) {
		if (this.#grown.has(key)) this.#grown.set(key, { corners, faces });
	}
	ground(all: readonly Named[]): Ground | null {
		const parts = all.flatMap(({ key, how }) => {
			const part = this.#grown.get(key);
			return part ? [{ ...part, how }] : [];
		});
		return parts.length ? new Ground(parts) : null;
	}
}
