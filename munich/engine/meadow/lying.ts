// How high the ground one sees lies where grass grows. The city's ground is made of triangles, some
// of them thirty metres long; between their corners they lie a finger or a hand over or under the
// true height. Whoever walks there never notices, but blades as high as a finger would stand
// buried. So the difference is worked out once for every lawn, on a grid of a few metres.
import { WORLD } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { kindOf } from '../ground/kinds';

/** Metres from point to point: between them the difference runs evenly. */
const STEP = 3;
/** Numbers in a row of the baked list of pieces, and what a point without a lawn holds. */
const WORDS = 9;
const NONE = -32768;

const cols = Math.ceil((WORLD.maxX - WORLD.minX) / STEP) + 1;
const rows = Math.ceil((WORLD.maxZ - WORLD.minZ) / STEP) + 1;
type Corner = { x: number; y: number; z: number };

class Gap {
	/** Millimetres the ground lies over the true height. */
	private readonly at = new Int16Array(cols * rows).fill(NONE);

	constructor(private readonly height: HeightAt) {}

	/** Writes down all points of the grid under one triangle, or the nearest one to its middle. */
	add(a: Corner, b: Corner, c: Corner): void {
		const whole = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
		if (Math.abs(whole) < 1e-3) return;
		const u = (v: number) => (v - WORLD.minX) / STEP;
		const w = (v: number) => (v - WORLD.minZ) / STEP;
		let any = false;
		const last = {
			i: Math.min(u(Math.max(a.x, b.x, c.x)), cols - 1),
			j: Math.min(w(Math.max(a.z, b.z, c.z)), rows - 1)
		};
		for (let j = Math.max(Math.ceil(w(Math.min(a.z, b.z, c.z))), 0); j <= last.j; j++)
			for (let i = Math.max(Math.ceil(u(Math.min(a.x, b.x, c.x))), 0); i <= last.i; i++) {
				const x = WORLD.minX + i * STEP;
				const z = WORLD.minZ + j * STEP;
				const f = ((x - a.x) * (c.z - a.z) - (z - a.z) * (c.x - a.x)) / whole;
				const g = ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / whole;
				if (f < 0 || g < 0 || f + g > 1) continue;
				this.set(j * cols + i, a.y + (b.y - a.y) * f + (c.y - a.y) * g - this.height(x, z));
				any = true;
			}
		if (any) return;
		const [x, z] = [(a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3];
		const [i, j] = [Math.round(u(x)), Math.round(w(z))];
		if (i < 0 || j < 0 || i >= cols || j >= rows || this.at[j * cols + i] !== NONE) return;
		this.set(j * cols + i, (a.y + b.y + c.y) / 3 - this.height(x, z));
	}

	private set(k: number, metres: number): void {
		this.at[k] = Math.max(Math.min(Math.round(metres * 1000), 32767), -32767);
	}

	/** Metres, evenly between the points that know. */
	read(x: number, z: number): number {
		const u = (x - WORLD.minX) / STEP;
		const w = (z - WORLD.minZ) / STEP;
		const i = Math.floor(u);
		const j = Math.floor(w);
		if (i < 0 || j < 0 || i >= cols - 1 || j >= rows - 1) return 0;
		let sum = 0;
		let all = 0;
		for (let k = 0; k < 4; k++) {
			const own = this.at[(j + (k >> 1)) * cols + i + (k & 1)]!;
			if (own === NONE) continue;
			const much = (k & 1 ? u - i : 1 - u + i) * (k & 2 ? w - j : 1 - w + j) + 1e-6;
			sum += own * much;
			all += much;
		}
		return all ? sum / all / 1000 : 0;
	}
}

/** The height of the city's ground as its triangles have it, on lawns. */
export function lying(arrays: Arrays, height: HeightAt): HeightAt {
	const pieces = arrays.pieces as Int32Array;
	const xz = arrays.xz as Uint16Array;
	const index = arrays.index as Uint32Array;
	const lift = arrays.lift as Uint8Array;
	const kinds = arrays.kinds as Uint8Array;
	const grass = kindOf('grass');
	const gap = new Gap(height);
	const add = (near: boolean) => {
		for (let p = 0; p < pieces.length; p += WORDS) {
			const [, zone, x0, z0, size, v0, , i0, n] = pieces.subarray(
				p,
				p + WORDS
			) as unknown as number[];
			if (kinds[p / WORDS] !== grass || (zone === 1) !== near) continue;
			const corner = (k: number): Corner => {
				const v = v0! + index[k]!;
				const x = x0! + (xz[v * 2]! / 65535) * size!;
				const z = z0! + (xz[v * 2 + 1]! / 65535) * size!;
				return { x, z, y: height(x, z) + (lift[v]! - 128) / 100 };
			};
			for (let k = i0!; k < i0! + n!; k += 3) gap.add(corner(k), corner(k + 1), corner(k + 2));
		}
	};
	// The centre is there twice; what it looks like from near by, kerbs and all, has the last word.
	add(false);
	add(true);
	return (x, z) => height(x, z) + gap.read(x, z);
}
