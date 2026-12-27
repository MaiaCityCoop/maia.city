// Hands, from the wrist ring of border.ts to the finger tips: as long as a face from chin to
// hairline. Near by every finger has its joints, its own length and bend, and a nail.
import { isMeasured, measuredArm } from '../measured';
import { B } from '../motion/bones';
import { between } from '../random';
import { wristHold, wristSides } from './border';
import { type Fine, HAND_MARK, MARKS, PAINT } from './paint';
import { cross, type Hold, oval, type Ring, type Shape, sub, unit, type V3 } from './shape';

/** y, half thickness, half width, middle in z: from the finger tips to the wrist. */
const MITTEN = [
	[0.717, 0.004, 0.012, -0.009],
	[0.732, 0.0085, 0.027, -0.008],
	[0.768, 0.0105, 0.034, -0.007],
	[0.806, 0.0138, 0.0405, -0.005],
	[0.84, 0.0155, 0.038, -0.004],
	[0.868, 0.0175, 0.031, -0.002],
	[0.895, 0.0195, 0.0265, 0],
	[0.93, 0.021, 0.028, 0.002]
] as const;
/**
 * The palm alone: it thins out into the webs between the fingers, is thick at the heel, and where
 * the two bones of the arm end it is a little fuller than the forearm, whose edge it covers.
 */
const PALM = [
	[0.789, 0.003, 0.0325, -0.0045],
	[0.8, 0.0076, 0.0378, -0.0045],
	[0.815, 0.0116, 0.0402, -0.0045],
	[0.837, 0.0148, 0.0392, -0.0045],
	[0.866, 0.0176, 0.0325, -0.002],
	[0.888, 0.0212, 0.0275, 0],
	[0.903, 0.0238, 0.028, 0.0005],
	[0.92, 0.017, 0.021, 0.001]
] as const;
/** z of the knuckle, height of it, length and bend of the four fingers. */
const FINGERS = [
	[-0.0325, 0.807, 0.071, 0.14],
	[-0.0135, 0.811, 0.085, 0.16],
	[0.0055, 0.808, 0.079, 0.22],
	[0.0235, 0.801, 0.064, 0.25]
] as const;
/** Along a finger: the share of its length, its half thickness, how much of the bend is made here. */
const JOINTS = [
	[-0.2, 0.009, 0],
	[0.08, 0.0099, 0.8],
	[0.44, 0.0087, 1.15],
	[0.58, 0.0079, 0.2],
	[0.78, 0.0076, 0.75],
	[0.93, 0.0066, 0.1],
	[1, 0.0032, 0]
] as const;

/** A finger as rings along a bent way; `back` is where its nail and knuckles look. */
function finger(
	s: Shape,
	way: readonly V3[],
	thick: readonly number[],
	back: V3,
	sides: number
): void {
	const rings = way.map((p, i): Ring => {
		const along = unit(sub(way[Math.min(i + 1, way.length - 1)]!, way[Math.max(i - 1, 0)]!));
		const wide = unit(cross(along, back));
		const out = cross(wide, along);
		const points = Array.from({ length: sides }, (_, k): V3 => {
			const a = ((k + 0.5) / sides) * Math.PI * 2;
			const [c, d] = [Math.cos(a) * thick[i]!, Math.sin(a) * thick[i]! * 0.94];
			return [0, 1, 2].map((j) => p[j]! + out[j]! * c + wide[j]! * d) as unknown as V3;
		});
		return { points, shade: between(0.72, 0.95, i / (way.length - 1)) };
	});
	const from = s.corners.length;
	s.loft([...rings, { points: Array(sides).fill(way.at(-1)!), shade: 0.95 }]);
	// The nail is the piece of skin on the back of the last joint.
	const corners = s.corners.slice(from);
	const [root, tip] = [way.at(-3)!, way.at(-1)!];
	for (let i = 0; i < corners.length; i += 3) {
		const three = corners.slice(i, i + 3);
		const middle = [0, 1, 2].map((j) => three.reduce((t, c) => t + c.p[j]! / 3, 0));
		const [ahead, all] = [root, tip].map((q) =>
			[0, 1, 2].reduce((t, j) => t + (middle[j]! - root[j]!) * (tip[j]! - root[j]!), 0 * q[0]!)
		);
		const long = [0, 1, 2].reduce((t, j) => t + (tip[j]! - root[j]!) ** 2, 0);
		const axis = [0, 1, 2].map((j) => root[j]! + ((tip[j]! - root[j]!) * ahead!) / long);
		const off = unit([0, 1, 2].map((j) => middle[j]! - axis[j]!) as unknown as V3);
		const nail =
			all! / long > 0.25 && off[0] * back[0] + off[1] * back[1] + off[2] * back[2] > 0.72;
		if (nail) for (const c of three) c.mark = HAND_MARK.nail / MARKS;
	}
}

/** A hand at rest: the palm to the thigh, fingers half closed, the thumb in front. */
export function hand(s: Shape, right: boolean, fine: Fine, k: number): void {
	if (isMeasured()) {
		measuredArm(s, { kind: k < 1 ? 'woman' : 'man', right, fine });
		return;
	}
	const side = right ? 1 : -1;
	const own: Hold = [right ? B.handR : B.handL, 0, 0];
	const wrist = wristHold(right);
	const close = fine === 'closest';
	const list = close
		? PALM
		: fine
			? MITTEN.filter((_, i) => i !== 2)
			: [MITTEN[1], MITTEN[3], MITTEN[6]];
	// Without fingers of its own the whole end of the hand curls towards the palm.
	const curl = (y: number) => (close ? 0 : 0.42 * Math.max(0.812 - y, 0));
	const at = (y: number) => side * (0.194 - (0.89 - y) * 0.07 - curl(y));
	s.with(PAINT.skin, own);
	s.loft(
		list.map(([y, rx, rz, z]) => ({
			points: oval(
				[at(y), y + 0.25 * curl(y), z],
				rx * k,
				rz * k,
				wristSides(fine),
				y < 0.87 ? 2.7 : 2.2
			),
			hold: y > 0.89 ? wrist : own,
			shade: y < 0.76 ? 0.7 : 0.9
		}))
	);
	if (!fine) return;
	const sides = close ? 6 : 4;
	// The ball of the thumb grows out of the heel of the hand, its nail looks ahead and out.
	const thumb: V3[] = [
		[at(0.878) + side * 0.001, 0.878, -0.012 * k],
		[at(0.848) - side * 0.005, 0.848, -0.0325 * k],
		[at(0.82) - side * 0.011, 0.82, -0.0485 * k],
		[at(0.803) - side * 0.0135, 0.801, -0.0535 * k],
		[at(0.785) - side * 0.016, 0.783, -0.0555 * k],
		[at(0.776) - side * 0.017, 0.775, -0.0555 * k]
	];
	const plump = [0.01, 0.0135, 0.0105, 0.0098, 0.0082, 0.004].map((r) => r * k);
	const few = <T>(all: readonly T[]) => (close ? [...all] : all.filter((_, i) => i % 2 || !i));
	finger(s, few(thumb), few(plump), unit([side * 0.75, 0.1, -0.66]), sides);
	if (!close) return;
	for (const [z, y0, long, bend] of FINGERS) {
		const way: V3[] = [];
		let [x, y, a, from] = [at(y0) + side * 0.0025, y0, 0.03, 0];
		for (const [share, , turn] of JOINTS) {
			const step = (share - from) * long * k;
			x -= side * Math.sin(a) * step;
			y -= Math.cos(a) * step;
			// Fingers lie side by side at the palm and close up towards the tips.
			way.push([x, y, (z - 0.004 - (z + 0.004) * 0.16 * Math.max(share, 0)) * k]);
			a += turn * bend;
			from = share;
		}
		const slim = z > 0.02 ? 0.86 : 1;
		finger(
			s,
			way,
			JOINTS.map(([, r]) => r * k * slim),
			[side, 0, 0],
			sides
		);
	}
}
