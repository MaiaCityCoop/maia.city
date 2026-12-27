// Snow that lies on the things of a yard: a soft cushion with a rounded edge on every roof, lid,
// rail and bench. It is built as thick as it ever gets; the shader (skins.ts) lets it sink to what
// has fallen, and without a snowfall it is not drawn at all.
import { type Matrix4, Vector3 } from 'three';
import type { V3 } from '../../lake/seehaus/mould';
import { type Heap, SKIN } from './heap';
import { pick } from './mix';

/** Points of a thing: metres along it, over its foot and out from its back. */
export type Spot = (u: number, y: number, v: number) => V3;
/** The points of a thing that has been put somewhere by a matrix. */
export const spotOf =
	(m: Matrix4): Spot =>
	(u, y, v) =>
		new Vector3(u, y, v).applyMatrix4(m).toArray() as V3;
/** Metres from its edge over which a cushion rounds off, and between two of its corners. */
const [ROUND, FINE] = [0.16, 0.42] as const;
/** Metres of the thickest cushion: a roof's. */
export const DEEP = 0.17;

/** How thick it lies `edge` metres in from the rim: steep first, then level. */
const swell = (edge: number, round: number) => {
	const k = Math.min(Math.max(edge / round, 0), 1);
	return Math.sqrt(1 - (1 - k) ** 2);
};

/** Places of the corners along one side: close together at both rims, where the snow bends. */
function along(half: number, round: number): number[] {
	const flat = half - round;
	const n = Math.max(Math.round((flat * 2) / FINE), 1);
	const rim = (half < 0.12 ? [0, 0.35] : [0, 0.12, 0.45]).map((k) => -half + round * k);
	const middle = Array.from({ length: n + 1 }, (_, i) => -flat + (2 * flat * i) / n);
	return [...rim, ...middle, ...rim.map((v) => -v).reverse()];
}

/**
 * A cushion on a level piece, its middle at `at` in the thing's own measure. `half` is half the
 * piece's length and depth, `fall` how far it drops for every metre out from the back.
 */
export function drift(
	h: Heap,
	p: Spot,
	at: V3,
	half: readonly [number, number],
	deep = DEEP,
	fall = 0
): void {
	const round = Math.min(ROUND, half[0] * 0.9, half[1] * 0.9);
	const [us, vs] = [along(half[0], round), along(half[1], round)];
	const own = pick(at[0] * 1.7 + half[0], 3) * 9;
	const thick = (u: number, v: number) => {
		const rim = swell(half[0] - Math.abs(u), round) * swell(half[1] - Math.abs(v), round);
		const wave = 0.82 + 0.13 * Math.sin(u * 2.3 + own) + 0.1 * Math.sin(v * 3.1 + u * 1.1 + own);
		return deep * rim * wave;
	};
	const [o, x, y, z] = [p(0, 0, 0), p(1, 0, 0), p(0, 1, 0), p(0, 0, 1)];
	const axis = (a: V3): V3 => [a[0] - o[0], a[1] - o[1], a[2] - o[2]];
	const [ex, ey, ez] = [axis(x), axis(y), axis(z)];
	h.of(SKIN.snow, 0xffffff);
	const { shift } = h;
	h.shift = [0, 0];
	const first = h.corners;
	for (const v of vs)
		for (const u of us) {
			const d = 0.02;
			const up = thick(u, v);
			const [a, b] = [
				(thick(u - d, v) - thick(u + d, v)) / (2 * d),
				(thick(u, v - d) - thick(u, v + d)) / (2 * d) + fall
			];
			const long = Math.hypot(a, 1, b);
			const n = [0, 1, 2].map((k) => (ex[k]! * a + ey[k]! + ez[k]! * b) / long);
			// It hangs a finger's breadth over the edge, as snow does.
			const over = 1 + (0.03 * (1 - up / deep)) / Math.max(half[1], 0.2);
			const spot = p(at[0] + u * over, at[1] - v * fall + up, at[2] + v * over);
			h.corner(spot, n as unknown as V3, [0, up]);
		}
	const wide = us.length;
	for (let j = 0; j + 1 < vs.length; j++)
		for (let i = 0; i + 1 < wide; i++) {
			const a = first + j * wide + i;
			h.index.push(a, a + wide, a + wide + 1, a, a + wide + 1, a + 1);
		}
	h.shift = shift;
}
