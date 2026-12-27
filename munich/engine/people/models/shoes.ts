// Shoes: a sole that stands out a little, an upper that rounds over the foot, an open ankle.
import { B } from '../motion/bones';
import { soft } from './grow/field';
import { type Fine, PAINT } from './paint';
import type { Ring, Shape, V3 } from './shape';

/** z, half width, top of the upper, height of the sole's edge. Heel first. */
const SHOE: readonly (readonly [number, number, number, number])[] = [
	[0.08, 0.016, 0.06, 0.01],
	[0.073, 0.03, 0.084, 0.003],
	[0.048, 0.0365, 0.104, 0.001],
	[0.0, 0.0365, 0.108, 0.001],
	[-0.045, 0.0385, 0.092, 0.002],
	[-0.085, 0.043, 0.072, 0.002],
	[-0.12, 0.0465, 0.061, 0.002],
	[-0.15, 0.0435, 0.055, 0.004],
	[-0.174, 0.036, 0.051, 0.008],
	[-0.19, 0.024, 0.045, 0.012],
	[-0.197, 0.012, 0.037, 0.016]
];

export function shoes(s: Shape, fine: Fine, small: boolean): void {
	const close = fine === 'closest';
	const sides = close ? 12 : fine ? 7 : 5;
	const k = small ? 0.92 : 1;
	for (const right of [false, true]) {
		s.with(PAINT.shoe, [right ? B.footR : B.footL, 0, 0]);
		const list = close ? SHOE : (fine ? [0, 1, 3, 5, 7, 9, 10] : [1, 4, 9]).map((i) => SHOE[i]!);
		const rings = list.map(([z, w, top, sole]): Ring => {
			// The inner edge of a foot is nearly straight, the outer one bows to the little toe.
			const bow = 0.004 * soft(-0.02, -0.12, z);
			const x = right ? 0.092 - z * 0.08 + bow : -0.092 + z * 0.08 - bow;
			// Round from the sole's one edge over the top to the other, then flat back underneath.
			const points = Array.from({ length: sides }, (_, i): V3 => {
				const t = i / (sides - 1);
				const a = Math.PI * t;
				const edge = t < 0.02 || t > 0.98;
				const c = -Math.cos(a);
				const out = Math.sign(c) * Math.abs(c) ** 0.75 * w * k * (edge ? 1.06 : 1);
				const rise = Math.sin(a) ** 0.8 * (top - sole - 0.022) + (edge ? 0 : 0.022);
				return [x + out, sole + rise, z * k + (small ? 0.004 : 0)];
			});
			return { points, shades: points.map(([, y]) => 0.5 + 0.5 * soft(0.0, 0.05, y)) };
		});
		s.loft(rings);
		if (fine) s.cap(rings[0]!, true).cap(rings[rings.length - 1]!, true);
	}
}
