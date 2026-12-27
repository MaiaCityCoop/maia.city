// The grass of the southern lawns as people use it: high where no mower gets down the bank, short
// and yellow beside the paths, thin where half the town has lain all summer. It is asked while the
// city is built, before the river is there, so the foot of the grass is told by a table.
import type { Pt } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { bare, type Green, type GreenAt, REACH } from '../meadow/contract';
import { unrest } from '../water/shore';
import { onCourse, placeAt } from './course';
import { Near, ours, waysOf } from './ways';

/** Metres from the river's middle to where the grass ends, one number for every twenty metres down
 * the river: measured on the river's own outline (shore/rims.ts), which the gate holds them to. */
const EVERY = 20;
export const FOOT = {
	right: [
		47, 41, 32, 24, 33, 29, 28, 29, 26, 29, 34, 37, 43, 43, 42, 42, 41, 40, 38, 36, 34, 34, 34, 33,
		34, 35, 36, 40, 46, 46, 44, 43, 38, 36, 34, 32, 33, 27, 25, 25, 26, 27, 27, 29, 31, 34, 38, 38,
		38, 38, 33, 35, 34, 34, 37, 40, 42, 43, 41, 45, 49, 51, 51, 53, 52, 52, 52, 49, 48, 49, 46, 44,
		41, 38, 34, 30, 30, 32, 34, 36, 38, 40, 40, 44, 49, 55, 57, 57, 54, 50, 47, 44, 46, 56, 62
	],
	left: [
		21, 22, 22, 23, 23, 23, 25, 24, 22, 20, 19, 21, 19, 21, 23, 25, 25, 62, 52, 43, 29, 26, 26, 22,
		19, 18, 18, 18, 21, 23, 23, 23, 23, 24, 25, 26, 28, 29, 31, 32, 33, 34, 35, 36, 37, 37, 41, 41,
		40, 40, 39, 39, 38, 38, 38, 38, 38, 39, 40, 41, 41, 41, 41, 40, 39, 38, 37, 36, 34, 32, 30, 28,
		26, 24, 23, 22, 21, 19, 18, 18, 18, 19, 20, 21, 22, 24, 25, 26, 30, 34, 38, 42, 46, 48, 50
	]
} as const;
/** Metres down the river up to which this holds. */
export const LAWNS = (FOOT.right.length - 1) * EVERY;

export function footAt(s: number, side: 'right' | 'left'): number {
	const row = FOOT[side];
	const u = Math.min(Math.max(s / EVERY, 0), row.length - 1.001);
	const i = Math.floor(u);
	return row[i]! + (row[i + 1]! - row[i]!) * (u - i);
}

const ease = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
/** How many come: the lawns at the two road bridges are the fullest. */
const crowded = (s: number): number =>
	0.35 +
	0.65 * Math.max(Math.exp(-(((s - 1690) / 260) ** 2)), Math.exp(-(((s - 1010) / 200) ** 2)));

/** Metres down the river and across for any place; asked once for every four metres square. */
function placed(): (x: number, z: number) => Pt | null {
	const cells = new Map<number, readonly number[] | null>();
	return (x, z) => {
		const [i, j] = [Math.floor(x / 4), Math.floor(z / 4)];
		const key = i * 10000 + j;
		let cell = cells.get(key);
		if (cell === undefined) {
			const [cx, cz] = [i * 4 + 2, j * 4 + 2];
			const c = onCourse(cx, cz);
			if (c) {
				const [a, b, r] = [
					placeAt(c[0] - 1, c[1]),
					placeAt(c[0] + 1, c[1]),
					placeAt(c[0], c[1] + 1)
				];
				const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				const o = placeAt(c[0], c[1]);
				const down = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
				cell = [cx, cz, ...c, ...down, r[0] - o[0], r[1] - o[1]] as number[];
			} else cell = null;
			cells.set(key, cell);
		}
		if (!cell) return null;
		const [cx, cz, s, v, dx, dz, rx, rz] = cell as [number, number, number, number, ...number[]];
		const [px, pz] = [x - cx, z - cz];
		return [s + px * dx! + pz * dz!, v + px * rx! + pz * rz!];
	};
}

/** The islands between the river's arms, where no mower goes: grass to the knee up to the trunks. */
function wild(x: number, z: number, out: Green): Green {
	const patch = 0.5 + 0.5 * unrest(x, z, 7.5, 85);
	out.bank = 0.62 + 0.38 * patch;
	out.meadow = 1 - out.bank;
	out.flowers = 0;
	out.wear = Math.min(out.wear, 0.12);
	// Between willows light comes in from the side: nothing is as dark there as in a wood.
	out.shade = Math.min(out.shade, 0.55);
	out.mow = null;
	return out;
}

/** What the city says grows here, and on the southern banks what is left of it. */
export function southGreen(city: GreenAt, streets: { meta: unknown; arrays: Arrays }): GreenAt {
	const at = placed();
	let near: Near | undefined;
	return (x, z, out) => {
		city(x, z, out);
		if (z < 650 || x > 700 || out.edge <= -REACH) return out;
		const c = at(x, z);
		if (!c || c[0] < 0 || c[0] > LAWNS || !ours(...c)) return out;
		const [s, v] = c;
		const right = v > 0;
		const up = Math.abs(v) - footAt(s, right ? 'right' : 'left');
		// The map draws its lawns out over what the river has made gravel since.
		if (right && up < -1.6 && up > -17) return bare(out);
		if (up < -6) return wild(x, z, out);
		if (up > 75) return out;
		near ??= new Near(waysOf(streets));
		const off = near.off(x, z);
		const patch = 0.5 + 0.5 * unrest(x, z, 6.5, 82);
		const foot = ease(6.5, 2, up + 3 * patch) * ease(0.5, 1.6, off);
		out.bank = Math.max(out.bank, 0.85 * foot);
		out.meadow = Math.min(out.meadow, 1 - out.bank);
		out.flowers = Math.min(out.flowers, 1 - out.bank - out.meadow);
		// Shoes and wheels beside the path; and where towels lie, day after day.
		const beside = 0.55 * ease(1.7, 0.1, off) * (0.35 + 0.65 * patch);
		const big = 0.5 + 0.5 * unrest(x, z, 17, 83);
		const lain = right ? 0.42 * crowded(s) * ease(0.52, 0.86, 0.6 * patch + 0.4 * big) : 0;
		out.wear = Math.max(out.wear, beside, lain * (1 - foot));
		if (foot > 0.1) out.mow = null;
		return out;
	};
}
