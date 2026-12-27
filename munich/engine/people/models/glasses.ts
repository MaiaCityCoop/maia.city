// Glasses to see with, and dark ones against the sun: two lenses, a bridge, and arms to the ears.
import { B } from '../motion/bones';
import { type Fine, PAINT } from './paint';
import { Shape, unit, type V3 } from './shape';

export function glasses(dark: boolean, fine: Fine): Shape {
	const s = new Shape();
	const rim = fine === 'closest' ? 12 : fine ? 8 : 6;
	const [wide, high] = dark ? [0.0265, 0.0205] : [0.0225, 0.0165];
	for (const side of [1, -1]) {
		const lens = Array.from({ length: rim }, (_, i): V3 => {
			const a = (i / rim) * Math.PI * 2;
			const [c, q] = [Math.cos(a), Math.sin(a)];
			// Flat above, round below, and bent a little around the face.
			const x = side * 0.0325 + Math.sign(c) * Math.abs(c) ** 0.8 * wide;
			const y = 1.6535 + (q > 0 ? 0.8 : 1) * q * high - (dark ? 0.001 : 0);
			return [x, y, -0.1005 + Math.max(Math.abs(x) - 0.02, 0) ** 1.4 * 1.6 - (y - 1.6535) * 0.08];
		});
		if (dark) {
			s.with(PAINT.black, [B.head, 0, 0]);
			const middle: V3 = [side * 0.0325, 1.653, -0.1025];
			for (let i = 0; i < rim; i++) {
				const [a, b] = [lens[i]!, lens[(i + 1) % rim]!];
				s.face(middle, b, a);
			}
			for (const c of s.corners) c.n = unit([c.p[0] * 4, (c.p[1] - 1.65) * 3, -1]);
		}
		s.with(PAINT.black, [B.head, 0, 0]);
		// Further off a rim must be thicker than it is, or it is finer than the picture.
		const thick = fine === 'closest' ? 0.0011 : 0.0019;
		if (fine) s.tube([...lens, lens[0]!], dark ? 0.0016 : thick, fine === 'closest' ? 4 : 3, false);
		s.tube(
			[
				[side * 0.056, 1.66, -0.0925],
				[side * 0.0695, 1.661, -0.083],
				[side * 0.0755, 1.657, 0.004]
			],
			0.0014,
			3,
			false
		);
	}
	return s.tube(
		[
			[-0.0105, 1.658, -0.1005],
			[0, 1.6605, -0.1035],
			[0.0105, 1.658, -0.1005]
		],
		0.0013,
		4,
		false
	);
}
