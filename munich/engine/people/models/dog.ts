// A dog on the bones of a person: its rear is the hips, its shoulders the chest, its front legs
// the arms.
import { B } from '../motion/bones';
import { PAINT } from './paint';
import { type Hold, oval, type Ring, Shape, type V3 } from './shape';

/** A dog of 55 cm at the shoulder on the common skeleton; smaller dogs are scaled. */
export function dog(fine: boolean): Shape {
	const s = new Shape().with(PAINT.hair);
	const sides = fine ? 9 : 5;
	/** z, half width, middle height, half height, share of the front bones. */
	const body = [
		[0.36, 0.0, 0.5, 0.0, 0],
		[0.34, 0.06, 0.48, 0.07, 0],
		[0.22, 0.09, 0.47, 0.1, 0],
		[0.02, 0.085, 0.47, 0.095, 0.5],
		[-0.2, 0.1, 0.46, 0.13, 1],
		[-0.32, 0.085, 0.5, 0.11, 1],
		[-0.42, 0.055, 0.6, 0.075, 1],
		[-0.47, 0.05, 0.66, 0.06, 1]
	] as const;
	const upright = (z: number, w: number, y: number, h: number, hold: Hold): Ring => ({
		points: Array.from({ length: sides }, (_, i): V3 => {
			const a = (i / sides) * Math.PI * 2;
			return [-Math.cos(a) * w, y + Math.sin(a) * h, z];
		}),
		hold
	});
	s.loft(body.map(([z, w, y, h, f]) => upright(z, w, y, h, [B.hips, B.chest, f])));
	const face: Hold = [B.head, 0, 0];
	s.loft([
		upright(-0.4, 0.04, 0.68, 0.05, face),
		upright(-0.45, 0.062, 0.71, 0.066, face),
		upright(-0.53, 0.055, 0.705, 0.058, face),
		upright(-0.58, 0.033, 0.685, 0.034, face),
		upright(-0.66, 0.026, 0.675, 0.028, face),
		upright(-0.68, 0.0, 0.675, 0.0, face)
	]);
	s.with(PAINT.hair, face);
	for (const x of [-0.045, 0.045])
		s.tube(
			[
				[x, 0.75, -0.45],
				[x * 1.5, 0.74, -0.455],
				[x * 1.65, 0.67, -0.47]
			],
			[0.018, 0.022, 0.006],
			4
		);
	legsOfDog(s, fine);
	s.with(PAINT.hair, [B.handL, 0, 0]);
	s.tube(
		[
			[0, 0.53, 0.33],
			[0, 0.6, 0.45],
			[0, 0.7, 0.52]
		],
		[0.024, 0.018, 0.006],
		4
	);
	s.with(PAINT.accent, [B.chest, 0, 0]);
	if (fine)
		s.tube(
			[
				[0, 0.65, -0.4],
				[0.25, 0.8, -0.05],
				[0.62, 0.9, 0.42]
			],
			0.006,
			3,
			false
		);
	return s;
}

function legsOfDog(s: Shape, fine: boolean): void {
	const sides = fine ? 6 : 4;
	for (const x of [-0.06, 0.06]) {
		const right = x > 0;
		const leg = (z: number, up: number, low: number, thick: number) => {
			const ring = (y: number, dz: number, r: number, hold: Hold): Ring => ({
				points: oval([x, y, z + dz], r, r * 1.25, sides, 2),
				hold
			});
			s.with(PAINT.hair);
			s.loft([
				ring(0.005, -0.02, 0.026, [low, 0, 0]),
				ring(0.05, -0.005, 0.02, [low, 0, 0]),
				ring(0.24, 0, 0.024, [low, up, 0.5]),
				ring(0.44, 0, thick, [up, 0, 0]),
				ring(0.5, 0, 0.01, [up, 0, 0])
			]);
		};
		leg(0.27, right ? B.thighR : B.thighL, right ? B.shinR : B.shinL, 0.06);
		leg(-0.25, right ? B.upperR : B.upperL, right ? B.foreR : B.foreL, 0.045);
	}
}
