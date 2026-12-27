// How high the shoulders are, seen from above: the hulls of forms.ts know every slice of a body but
// not what lies flat, and cloth hangs from there. A smooth sheet over chest, back and upper arms,
// the right half, 7 mm above the body; the neck is cut off where a collar stands.
import { BODY, type Source } from './source';
import { share } from './cut';

/** Metres: from the middle outwards, from front to back, and the steps of the grid. */
export const YOKE = { wide: 28, deep: 32, front: -0.15, step: 0.01, low: 1.2, high: 1.53 } as const;
const OFF = 0.007;

export function yoke(s: Source, p: Float64Array): Float64Array {
	const { wide, deep, front, step, low, high } = YOKE;
	const top = new Float64Array(wide * deep).fill(low);
	const own = (i: number) =>
		i < BODY && share(s, i, ['hips', 'chest', 'neck', 'upperR', 'upperL']) > 0.5;
	const put = (a: number, b: number, c: number) => {
		const [ax, ay, az] = [p[a * 3]!, p[a * 3 + 1]!, p[a * 3 + 2]!];
		const [bx, by, bz] = [p[b * 3]! - ax, p[b * 3 + 1]! - ay, p[b * 3 + 2]! - az];
		const [cx, cy, cz] = [p[c * 3]! - ax, p[c * 3 + 1]! - ay, p[c * 3 + 2]! - az];
		const area = bx * cz - bz * cx;
		if (Math.abs(area) < 1e-10) return;
		const cell = (v: number, from: number) => (v - from) / step;
		const xs = [ax, ax + bx, ax + cx];
		const zs = [az, az + bz, az + cz];
		for (
			let i = Math.max(Math.ceil(cell(Math.min(...xs), 0)), 0);
			i <= cell(Math.max(...xs), 0);
			i++
		)
			for (
				let k = Math.max(Math.ceil(cell(Math.min(...zs), front)), 0);
				k <= cell(Math.max(...zs), front);
				k++
			) {
				if (i >= wide || k >= deep) continue;
				const [x, z] = [i * step - ax, front + k * step - az];
				const [u, v] = [(x * cz - z * cx) / area, (z * bx - x * bz) / area];
				if (u < -0.001 || v < -0.001 || u + v > 1.002) continue;
				const y = Math.min(ay + u * by + v * cy, high);
				top[k * wide + i] = Math.max(top[k * wide + i]!, y);
			}
	};
	for (const [a, b, c, d] of s.quads as [number, number, number, number][]) {
		if (![a, b, c, d].every(own)) continue;
		put(a, b, c);
		put(a, c, d);
	}
	// Where the neck stands there is no shoulder to be seen from above.
	for (let k = 0; k < deep; k++)
		for (let i = 0; i < wide; i++)
			if (Math.hypot((i * step) / 0.064, (front + k * step - 0.008) / 0.062) < 1)
				top[k * wide + i] = high;
	return smooth(top);
}

/** Dents and collar bones go, slopes stay; it never comes closer to the body than it was. */
function smooth(top: Float64Array): Float64Array {
	const { wide, deep } = YOKE;
	let now = top;
	for (let round = 0; round < 3; round++) {
		const next = new Float64Array(now.length);
		for (let k = 0; k < deep; k++)
			for (let i = 0; i < wide; i++) {
				const at = (di: number, dk: number) =>
					now[
						Math.min(Math.max(k + dk, 0), deep - 1) * wide + Math.min(Math.abs(i + di), wide - 1)
					]!;
				const mild =
					(4 * at(0, 0) +
						2 * (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) +
						at(1, 1) +
						at(-1, 1) +
						at(1, -1) +
						at(-1, -1)) /
					16;
				next[k * wide + i] = Math.max(mild, top[k * wide + i]!);
			}
		now = next;
	}
	return now.map((v) => v + OFF);
}
