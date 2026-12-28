// Every line a vehicle can follow, sampled evenly into flat arrays, so that a place on it costs two
// reads and the simulation makes no garbage.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { even, lengthOf } from './line';

/** Asphalt lies this much lower than the pavements. */
export const KERB = 0.1;
/** Sideways pull a driver accepts, in m/s². */
const PULL = 1.9;
/** Braking that nobody in the car minds. */
export const EASE = 1.6;

export type Spot = { x: number; y: number; z: number; dx: number; dz: number };

type Lined = { line: Pt[]; limit: number; pull?: number; step?: number };

export class Paths {
	readonly first: Int32Array;
	readonly samples: Int32Array;
	readonly length: Float32Array;
	readonly x: Float32Array;
	readonly y: Float32Array;
	readonly z: Float32Array;
	/** The highest speed at each sample: the limit, less in curves and before them. */
	readonly cap: Float32Array;

	private constructor(all: readonly Pt[][]) {
		const total = all.reduce((n, l) => n + l.length, 0);
		this.first = new Int32Array(all.length);
		this.samples = new Int32Array(all.length);
		this.length = new Float32Array(all.length);
		this.x = new Float32Array(total);
		this.y = new Float32Array(total);
		this.z = new Float32Array(total);
		this.cap = new Float32Array(total);
	}

	/** Lays them line by line: some are ten kilometres long, and all of them together are seven
	 * hundred. */
	static *of(lines: readonly Lined[], height: HeightAt, drop = KERB): Generator<void, Paths> {
		const all: Pt[][] = [];
		for (const [i, { line, step }] of lines.entries()) {
			all.push(even(line, step ?? 1));
			if (line.length > 200 || i % 32 === 31) yield;
		}
		const paths = new Paths(all);
		yield;
		let at = 0;
		for (const [i, line] of all.entries()) {
			paths.lay(i, at, line, lines[i]!, (x, z) => height(x, z) - drop);
			at += line.length;
			if (line.length > 200 || i % 32 === 31) yield;
		}
		return paths;
	}

	private lay(i: number, at: number, line: Pt[], as: Lined, height: HeightAt): void {
		const { limit, pull = PULL, step = 1 } = as;
		this.first[i] = at;
		this.samples[i] = line.length;
		this.length[i] = Math.max(lengthOf(line), 0.01);
		line.forEach((p, k) => {
			this.x[at + k] = p[0];
			this.z[at + k] = p[1];
			this.y[at + k] = height(p[0], p[1]);
			this.cap[at + k] = Math.min(limit, bendSpeed(line, k, pull, Math.round(4 / step)));
		});
		const gap = this.length[i]! / Math.max(line.length - 1, 1);
		for (let k = at + line.length - 2; k >= at; k--)
			this.cap[k] = Math.min(this.cap[k]!, Math.sqrt(this.cap[k + 1]! ** 2 + 2 * EASE * gap));
	}

	/** Writes the place and the direction at `s` metres along a path; past its ends it runs straight on. */
	at(path: number, s: number, out: Spot): Spot {
		const n = this.samples[path]! - 1;
		const base = this.first[path]!;
		const u = (s / this.length[path]!) * n;
		const i = Math.min(Math.max(Math.floor(u), 0), n - 1);
		const f = u - i;
		const a = base + i;
		const ax = this.x[a]!;
		const az = this.z[a]!;
		const dx = this.x[a + 1]! - ax;
		const dz = this.z[a + 1]! - az;
		const d = Math.sqrt(dx * dx + dz * dz) || 1;
		out.x = ax + dx * f;
		out.z = az + dz * f;
		out.y = this.y[a]! + (this.y[a + 1]! - this.y[a]!) * Math.min(Math.max(f, 0), 1);
		out.dx = dx / d;
		out.dz = dz / d;
		return out;
	}

	speedAt(path: number, s: number): number {
		const n = this.samples[path]! - 1;
		const i = Math.min(Math.max(Math.round((s / this.length[path]!) * n), 0), n);
		return this.cap[this.first[path]! + i]!;
	}
}

/** The speed for the circle through three points about 4 m apart. */
function bendSpeed(line: Pt[], k: number, pull: number, by: number): number {
	const a = line[Math.max(k - by, 0)]!;
	const b = line[k]!;
	const c = line[Math.min(k + by, line.length - 1)]!;
	const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
	const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
	const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
	if (area < 1e-6 || ab < 0.5 || bc < 0.5) return Infinity;
	return Math.max(Math.sqrt((pull * (ab * bc * ca)) / (2 * area)), 2.2);
}
