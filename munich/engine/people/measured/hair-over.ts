// Cards of long hair lie on the sheet that hangs (hair-sheet.ts). Both follow the same comb, but the
// sheet is made of large flat faces: every other card lay under it for a part of its way, unseen,
// and where it came out again there was a hard edge across the strands.
import type { Shape, V3 } from '../models/shape';
import { cross } from '../models/shape';
import type { Step } from './hair-grow';
import { HEART } from './hair-scalp';
import { dot, mix, plus, soft, unit } from './hair-strip';

/** Metres: how far below a sheet a card is looked for, and how far apart both are once it lies on top. */
const LAID = { deep: 0.024, least: 0.0006, more: 0.0024 } as const;

type Face = { a: V3; u: V3; v: V3; low: V3; high: V3 };

/** The faces a shape has by now, each with the box it lies in. */
function facesOf(s: Shape): Face[] {
	const faces: Face[] = [];
	for (let i = 0; i < s.corners.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map((k) => s.corners[i + k]!.p) as [V3, V3, V3];
		const box = (pick: typeof Math.min, more: number) =>
			[0, 1, 2].map((k) => pick(a[k]!, b[k]!, c[k]!) + more) as unknown as V3;
		const [low, high] = [box(Math.min, -LAID.deep), box(Math.max, LAID.deep)];
		faces.push({ a, u: plus(b, a, -1), v: plus(c, a, -1), low, high });
	}
	return faces;
}

/** Metres from a place up to the uppermost face over it, 0 where there is none close by. */
function above(faces: readonly Face[], p: V3, way: V3): number {
	let far = 0;
	for (const { a, u, v, low, high } of faces) {
		if (p[0] < low[0] || p[1] < low[1] || p[2] < low[2]) continue;
		if (p[0] > high[0] || p[1] > high[1] || p[2] > high[2]) continue;
		const h = cross(way, v);
		const det = dot(u, h);
		if (Math.abs(det) < 1e-12) continue;
		const o = plus(p, a, -1);
		const g = cross(o, u);
		const [s, t, d] = [dot(o, h) / det, dot(way, g) / det, dot(v, g) / det];
		if (s >= 0 && t >= 0 && s + t <= 1 && d < LAID.deep) far = Math.max(far, d);
	}
	return far;
}

/**
 * Lays ways of cards on all that `s` holds now. `depth` from 0 to 1 says which card lies over which
 * others, `wide` how broad it is: its edges have to clear the faces as well as its middle does.
 */
export function layer(s: Shape): (steps: Step[], depth: number, wide: number) => Step[] {
	const faces = facesOf(s);
	return (steps, depth, wide) => {
		const last = steps.length - 1;
		const ways = steps.map(({ p, n }) => {
			const flat = Math.max(p[1] - HEART[1], 0);
			return unit(plus(unit([p[0] - HEART[0], flat, p[2] - HEART[2]]), n, 1));
		});
		let up = steps.map(({ p }, i) => {
			const [a, b] = [steps[Math.max(i - 1, 0)]!.p, steps[Math.min(i + 1, last)]!.p];
			const side = unit(cross(unit(plus(b, a, -1)), ways[i]!));
			const most = Math.max(
				...[-0.45, 0, 0.45].map((k) => above(faces, plus(p, side, k * wide), ways[i]!))
			);
			// Locks that lie before a shoulder go up less, or they would stand off it.
			const calm = Math.max(soft(1.52, 1.6, p[1]), soft(-0.01, 0.03, p[2]));
			return most > 0 ? (most + LAID.least + LAID.more * depth) * mix(0.7, 1, calm) : 0;
		});
		// No step goes up alone, or the card would have a bump there.
		for (let pass = 0; pass < 2; pass++)
			up = up.map((own, i) =>
				Math.max(own, (up[Math.max(i - 1, 0)]! + up[Math.min(i + 1, last)]!) * 0.5)
			);
		return steps.map(({ p, n }, i) => ({
			// At its tip it goes back to the ends of the sheet and does not stand off them.
			p: plus(p, ways[i]!, up[i]! * (1 - 0.35 * soft(0.9, 1, i / last))),
			n
		}));
	};
}
