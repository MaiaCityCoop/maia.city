// Turns a rule that tells the distance to a body into a smooth skin of small quadrangles. For
// bodies that grow into each other: a robe, a mane, an arm on a shoulder.
import type { Clay, V3 } from '../look/clay';

export type Rule = (x: number, y: number, z: number) => number;

/** Melts two distances into each other over `k` metres. */
export const melt = (a: number, b: number, k: number): number => {
	const h = Math.max(k - Math.abs(a - b), 0) / k;
	return Math.min(a, b) - h * h * k * 0.25;
};
export const ball = (p: V3, at: V3, r: V3): number => {
	const [x, y, z] = [(p[0] - at[0]) / r[0], (p[1] - at[1]) / r[1], (p[2] - at[2]) / r[2]];
	const far = Math.hypot(x, y, z);
	return (far - 1) * Math.min(r[0], r[1], r[2]) * (far > 1 ? 1 : 0.9);
};
/** A limb from one point to another, thick at its two ends as told. */
export const limb = (p: V3, a: V3, b: V3, ra: number, rb: number): number => {
	const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	const t =
		((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz);
	const f = Math.min(Math.max(t, 0), 1);
	return (
		Math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dy * f, p[2] - a[2] - dz * f) -
		ra -
		(rb - ra) * f
	);
};

const EDGES = [0, 1, 2].flatMap((axis) =>
	[0, 1, 2, 3].map((k): [number, number] => {
		const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
		const from = ((k & 1) << u) | (((k >> 1) & 1) << v);
		return [from, from | (1 << axis)];
	})
);

/** Cells along the side of a block that is judged at once. */
const BLOCK = 6;
/** The rule at every point of a grid; whole blocks far from the skin are asked only once. */
function* sampled(
	rule: Rule,
	low: V3,
	[w, h, d]: [number, number, number],
	step: number
): Generator<void, Float32Array> {
	const value = new Float32Array(w * h * d);
	const half = ((BLOCK - 1) / 2) * step;
	for (let k0 = 0; k0 < d; k0 += BLOCK)
		for (let j0 = 0; j0 < h; j0 += BLOCK) {
			if (j0 % (BLOCK * 2) === 0) yield;
			for (let i0 = 0; i0 < w; i0 += BLOCK) {
				const [x, y, z] = [low[0] + i0 * step, low[1] + j0 * step, low[2] + k0 * step];
				const middle = rule(x + half, y + half, z + half);
				const far = Math.abs(middle) > half * 1.8 + 0.3;
				for (let k = k0; k < Math.min(k0 + BLOCK, d); k++)
					for (let j = j0; j < Math.min(j0 + BLOCK, h); j++)
						for (let i = i0; i < Math.min(i0 + BLOCK, w); i++)
							value[i + j * w + k * w * h] = far
								? middle
								: rule(low[0] + i * step, low[1] + j * step, low[2] + k * step);
			}
		}
	return value;
}

/** Corners set before somebody else has a turn: each asks the rule six times. */
const FEW = 100;

/** Puts the skin of a rule into a mould, a slice at a time; `step` metres from corner to corner. */
export function* skinOf(into: Clay, rule: Rule, low: V3, high: V3, step: number): Generator<void> {
	const size = low.map((v, k) => Math.ceil((high[k]! - v) / step) + 1) as [number, number, number];
	const [w, h, d] = size;
	const value = yield* sampled(rule, low, size, step);
	const strides = [1, w, w * h] as const;
	const number = new Int32Array(w * h * d).fill(-1);
	const grow = (x: number, y: number, z: number): V3 => {
		const e = step * 0.4;
		const g: V3 = [
			rule(x + e, y, z) - rule(x - e, y, z),
			rule(x, y + e, z) - rule(x, y - e, z),
			rule(x, y, z + e) - rule(x, y, z - e)
		];
		const l = Math.hypot(...g) || 1;
		return [g[0] / l, g[1] / l, g[2] / l];
	};
	const corner = (i: number, j: number, k: number): number => {
		const at = i + j * w + k * w * h;
		// Most cells lie wholly inside or outside.
		const first = value[at]! < 0;
		let cut = false;
		for (let c = 1; c < 8 && !cut; c++)
			cut = value[at + (c & 1) + ((c >> 1) & 1) * w + ((c >> 2) & 1) * w * h]! < 0 !== first;
		if (!cut) return -1;
		const v = Array.from(
			{ length: 8 },
			(_, c) => value[at + (c & 1) + ((c >> 1) & 1) * w + ((c >> 2) & 1) * w * h]!
		);
		const sum = [0, 0, 0];
		let n = 0;
		for (const [a, b] of EDGES) {
			const [va, vb] = [v[a]!, v[b]!];
			if (va < 0 === vb < 0) continue;
			const t = va / (va - vb);
			for (let q = 0; q < 3; q++) sum[q]! += ((a >> q) & 1) * (1 - t) + ((b >> q) & 1) * t;
			n++;
		}
		if (!n) return -1;
		const p = [i, j, k].map((c, q) => low[q]! + (c + sum[q]! / n) * step) as unknown as V3;
		return into.corner(p, grow(...p), [p[0] + p[2], p[1]]);
	};
	let waits = 0;
	for (let k = 0; k + 1 < d; k++)
		for (let j = 0; j + 1 < h; j++) {
			for (let i = 0; i + 1 < w; i++)
				waits += (number[i + j * w + k * w * h] = corner(i, j, k)) < 0 ? 0.02 : 1;
			if (waits < FEW) continue;
			waits = 0;
			yield;
		}
	for (let k = 1; k + 1 < d; k++) {
		if (k % 4 === 1) yield;
		for (let j = 1; j + 1 < h; j++)
			for (let i = 1; i + 1 < w; i++) {
				const at = i + j * w + k * w * h;
				for (let axis = 0; axis < 3; axis++) {
					const inside = value[at]! < 0;
					if (inside === value[at + strides[axis]!]! < 0) continue;
					const [u, v] = [strides[(axis + 1) % 3]!, strides[(axis + 2) % 3]!];
					const four = [at - u - v, at - v, at, at - u].map((c) => number[c]!);
					if (four.some((c) => c < 0)) continue;
					const [a, b, c, e] = four as [number, number, number, number];
					into.index.push(...(inside ? [a, b, c, a, c, e] : [a, c, b, a, e, c]));
				}
			}
	}
}
