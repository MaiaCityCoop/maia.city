// The four who play in the middle of the crinoline: a tuba, two horns and a drum, on stools round
// the mast. Whoever holds them is told in ../crinoline.ts, like every other guest.
import { Clay, type V3 } from '../../look/clay';
import type { RideKit } from '../../rides/kit';
import { PLAYERS, playerAt } from '../crinoline';
import { TAU } from '../pace';

const BRASS = 0xd9a83c;
/** A bell that opens along a line from `a` to `b`. */
function bell(c: Clay, a: V3, b: V3, r: number): void {
	const at = (t: number): V3 => [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t) as unknown as V3;
	const steps = [0, 0.4, 0.7, 0.86, 0.95, 1];
	const wide = [0.12, 0.17, 0.3, 0.5, 0.76, 1].map((k) => k * r);
	c.of(BRASS, 'metal').tube(steps.map(at), wide, 14);
	// One also looks into it.
	c.of(0x6a4a14, 'metal').tube([at(1), at(0.9), at(0.7)], [r * 0.97, r * 0.55, r * 0.2], 14);
}
function coil(c: Clay, [x, y, z]: V3, r: number, thick: number, across: boolean): void {
	const line = Array.from({ length: 21 }, (_, i): V3 => {
		const a = (i / 20) * TAU;
		const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
		return across ? [x + u, y + v, z] : [x, y + v, z + u];
	});
	c.of(BRASS, 'metal').tube(line, thick, 7);
}
const stool = (c: Clay): Clay =>
	c.of(0x6b4426, 'wood').turned(
		[0, -0.45, 0],
		[
			[0.17, 0],
			[0.05, 0.05],
			[0.05, 0.4],
			[0.18, 0.41],
			[0.18, 0.445],
			[0.01, 0.45]
		],
		12
	);
function tuba(): Clay {
	const c = stool(new Clay());
	coil(c, [0.04, 0.3, 0.3], 0.19, 0.036, true);
	coil(c, [0.04, 0.3, 0.35], 0.13, 0.026, true);
	bell(c, [0.23, 0.2, 0.3], [0.27, 1.06, 0.26], 0.23);
	c.of(BRASS, 'metal').tube(
		[
			[-0.14, 0.36, 0.3],
			[-0.12, 0.62, 0.28],
			[0, 0.695, 0.17]
		],
		0.012,
		6
	);
	return c;
}
function horn(): Clay {
	const c = stool(new Clay());
	c.of(BRASS, 'metal').tube(
		[
			[0, 0.695, 0.15],
			[0.01, 0.67, 0.34],
			[0.04, 0.64, 0.42]
		],
		0.011,
		6
	);
	coil(c, [0.05, 0.56, 0.42], 0.085, 0.016, false);
	bell(c, [0.05, 0.62, 0.44], [0.08, 0.6, 0.78], 0.1);
	return c;
}
function drum(): Clay {
	const c = stool(new Clay());
	const [y, z] = [0.36, 0.46];
	const ring = (x: number, r: number): V3[] =>
		Array.from({ length: 25 }, (_, i): V3 => {
			const a = (i / 24) * TAU;
			return [x, y + Math.cos(a) * r, z + Math.sin(a) * r];
		});
	const [a, b] = [ring(-0.17, 0.3), ring(0.17, 0.3)];
	for (let i = 0; i < 24; i++) {
		c.of(i % 4 < 2 ? 0x2c5f94 : 0xefe7d3).leaf(a[i]!, a[i + 1]!, b[i + 1]!, b[i]!);
		c.of(0xefe7d3).leaf([-0.171, y, z], a[i]!, a[i + 1]!, [-0.171, y, z]);
		c.leaf([0.171, y, z], b[i]!, b[i + 1]!, [0.171, y, z]);
	}
	for (const x of [-0.17, 0.17]) c.of(BRASS, 'metal').tube(ring(x, 0.305), 0.014, 5);
	return c;
}
export function band({ yard, move }: RideKit): void {
	const [low, high, beat] = [tuba(), horn(), drum()].map((shape) =>
		yard.kind({ shape, until: 60 })
	);
	for (let k = 0; k < PLAYERS; k++) move([low, high, beat, high][k]!, playerAt(k));
}
