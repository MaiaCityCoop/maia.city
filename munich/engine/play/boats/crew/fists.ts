// Hands that hold something, for people within arm's reach: four fingers around a bar, a thumb
// that closes from below, knuckles, the wrist. They hang from the skeleton where the plain hands
// did, half closed, thumb to the front, with the bare arm up to the elbow.
import { PAINT } from '../../../people/models/body';
import { oval, type Ring, Shape, type V3 } from '../../../people/models/shape';
import { B } from '../../../people/motion/bones';

/** The bar's middle and thickness as the hanging right hand knows it. */
const [BX, BY, R] = [0.164, 0.804, 0.019];

/** Rings of arm and hand: height, middle, thickness, width; and how much the next bone holds. */
const ARM = [
	[1.23, 0.194, 0.043, 0.047, 0.95],
	[1.17, 0.194, 0.0385, 0.042, 0.72],
	[1.12, 0.194, 0.0385, 0.0415, 0.24],
	[1.07, 0.194, 0.039, 0.042, 0.02],
	[1.02, 0.194, 0.0355, 0.0395, 0],
	[0.97, 0.194, 0.0285, 0.0345, 0],
	[0.935, 0.194, 0.0232, 0.0305, 0.05],
	[0.912, 0.194, 0.0212, 0.0288, 0.3],
	[0.894, 0.194, 0.0208, 0.0285, 0.7],
	[0.878, 0.194, 0.0212, 0.0305, 1],
	[0.86, 0.1935, 0.0205, 0.037, 1],
	[0.84, 0.1935, 0.0195, 0.042, 1],
	[0.822, 0.193, 0.0175, 0.043, 1],
	[0.808, 0.192, 0.012, 0.041, 1]
] as const;
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

function finger(s: Shape, side: number, z: number, long: number, thick: number): void {
	const path: V3[] = [];
	const radii: number[] = [];
	const far = R + thick * 0.9;
	// From the knuckle on the back of the hand around the bar towards the palm.
	const n = 9;
	for (let i = 0; i <= n; i++) {
		const a = -0.35 - (i / n) * (2.95 * long);
		path.push([
			side * (BX + Math.cos(a) * far * 1.06),
			BY + Math.sin(a) * far,
			z + 0.004 * Math.sin(i)
		]);
		// Joints are a little thicker than what lies between them.
		radii.push(thick * (i === 3 || i === 6 ? 1.08 : i === n ? 0.62 : 1) * (1 - 0.018 * i));
	}
	path.unshift([side * (BX + far + 0.006), BY + 0.03, z * 0.9]);
	radii.unshift(thick * 1.05);
	s.tube(path, radii, 7);
}

export function fists(): Shape {
	const s = new Shape();
	for (const side of [1, -1]) {
		s.with(PAINT.skin, [side > 0 ? B.handR : B.handL, 0, 0]);
		// From the elbow down to the knuckles in one skin; the wrist gives a little with the hand.
		const [up, fore, hand] = side > 0 ? [B.upperR, B.foreR, B.handR] : [B.upperL, B.foreL, B.handL];
		const arm: Ring[] = ARM.map(([y, x, rx, rz, soft]) => ({
			points: oval([side * x, y, 0.006 * smooth(0.9, 1, y)], rx, rz, 14, 2.15),
			hold: y > 1.05 ? [fore, up, soft] : [fore, hand, soft]
		}));
		s.loft(arm.reverse());
		for (const [z, long, thick] of [
			[-0.0315, 0.95, 0.0093],
			[-0.0105, 1, 0.0097],
			[0.0105, 0.97, 0.0092],
			[0.0305, 0.86, 0.0079]
		] as const)
			finger(s, side, z, long, thick);
		// The heel of the hand, against which the fingertips close.
		for (const [z, thick] of [
			[-0.006, 0.0205],
			[0.021, 0.0185]
		] as const)
			s.tube(
				[
					[side * 0.19, 0.888, z * 0.7],
					[side * 0.18, 0.87, z],
					[side * 0.168, 0.852, z],
					[side * 0.157, 0.838, z],
					[side * 0.149, 0.829, z]
				],
				[0.013, thick, thick * 1.02, thick * 0.86, thick * 0.45],
				8
			);
		// The ball of the thumb, and the thumb across the first two fingers.
		s.tube(
			[
				[side * 0.188, 0.884, -0.012],
				[side * 0.176, 0.855, -0.03],
				[side * 0.158, 0.831, -0.042],
				[side * 0.142, 0.811, -0.043],
				[side * 0.137, 0.795, -0.037],
				[side * 0.138, 0.783, -0.029]
			],
			[0.013, 0.0172, 0.0135, 0.0108, 0.0098, 0.0062],
			9
		);
	}
	return s;
}

/** Sleeves without the plain arms and hands that these fists come with. */
export function sleevesOf(shape: Shape): Shape {
	const s = new Shape();
	s.corners.push(...shape.corners.filter((c) => c.paint !== PAINT.skin));
	return s;
}
