// What people carry besides glasses, as pieces of clothing, so that it costs no draw call: a tray on
// the shoulder with four half chickens, which lies in the right palm (standing.ts, tray), and the
// gingerbread heart on its ribbon that somebody has been given.
import { B } from '../../../people/motion/bones';
import { PAINT } from '../../../people/models/paint';
import { Shape, type V3 } from '../../../people/models/shape';

export function chickens(): Shape {
	const s = new Shape();
	const still = [B.chest, 0, 0] as const;
	const [x, y, z] = [0.33, 1.525, -0.1];
	s.with(PAINT.steel, still).turned(
		[x, y, z],
		[
			[0.001, 0],
			[0.24, 0],
			[0.265, 0.02],
			[0.24, 0.008],
			[0.001, 0.008]
		],
		20
	);
	for (const [dx, dz] of [
		[-0.11, -0.1],
		[0.11, -0.1],
		[-0.11, 0.11],
		[0.11, 0.11]
	] as const) {
		s.with(PAINT.white, still).turned(
			[x + dx, y + 0.012, z + dz],
			[
				[0.001, 0],
				[0.09, 0],
				[0.105, 0.012],
				[0.001, 0.008]
			],
			14
		);
		// Whoever carries it has this colour for it (who.ts): roasted skin.
		s.with(PAINT.bag, still).turned(
			[x + dx, y + 0.02, z + dz],
			[
				[0.055, 0],
				[0.068, 0.02],
				[0.045, 0.045],
				[0.001, 0.052]
			],
			9
		);
		s.tube(
			[
				[x + dx + 0.03, y + 0.04, z + dz],
				[x + dx + 0.095, y + 0.035, z + dz + 0.02]
			],
			[0.024, 0.009],
			6
		);
	}
	return s;
}

/** `dough` is the paint that is brown on whoever wears it. */
export function givenHeart(dough: number): Shape {
	const s = new Shape();
	const on = [B.chest, 0, 0] as const;
	const [y, z] = [1.13, -0.142];
	const line = Array.from({ length: 22 }, (_, i): [number, number] => {
		const a = -(i / 22) * Math.PI * 2;
		const up = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
		return [16 * Math.sin(a) ** 3 * 0.0054, up * 0.0054];
	});
	const ring = (k: number, off: number) =>
		line.map(([a, b]): V3 => [a * k, y + b * k, z + off - 0.05 * Math.max(b, 0)]);
	s.with(dough, on).loft([
		...[{ points: ring(1, 0.012) }, { points: ring(1.04, 0) }, { points: ring(0.97, -0.012) }],
		{ points: ring(0.01, -0.013) }
	]);
	const rim = [...ring(0.88, -0.0145), ring(0.88, -0.0145)[0]!];
	s.with(PAINT.white, on).tube(rim, 0.0042, 4, false);
	const words = Array.from(
		{ length: 19 },
		(_, i): V3 => [-0.045 + i * 0.005, y + 0.012 + 0.009 * Math.sin(i * 2.1), z - 0.0148]
	);
	s.tube(words, 0.0024, 3, false);
	for (const side of [-1, 1])
		s.with(PAINT.accent, on).tube(
			[
				[side * 0.05, y + 0.045, z],
				[side * 0.085, 1.33, -0.128],
				[side * 0.082, 1.45, -0.05],
				[side * 0.06, 1.485, 0.03]
			],
			0.0035,
			4
		);
	return s;
}
