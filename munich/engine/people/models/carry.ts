// What people have with them: bags, phones, umbrellas, prams and wheelchairs, and their dogs.
// Things in a hand hang on its bone; things that stand on the ground hang on the prop bone.
import { B } from '../motion/bones';
import { PAINT } from './body';
import { type Hold, oval, type Ring, Shape, type V3 } from './shape';

const CHEST: Hold = [B.chest, 0, 0];
const PROP: Hold = [B.prop, 0, 0];

/** The umbrella's own zero is the hand; the stick goes up from there. */
export function umbrella(fine: boolean): Shape {
	const s = new Shape().with(PAINT.black, [B.held, 0, 0]);
	const sides = fine ? 8 : 6;
	const top = 0.86;
	if (fine)
		s.tube(
			[
				[0, -0.1, 0],
				[0, top + 0.06, 0]
			],
			0.008,
			4
		);
	s.with(PAINT.accent);
	const rows = fine ? [1, 0.8, 0.5, 0.2, 0] : [1, 0.55, 0];
	const ring = (t: number, inset: number): Ring => ({
		// Ribs hold the cloth out, between them it hangs in.
		points: Array.from({ length: sides * 2 }, (_, i): V3 => {
			const a = (i / (sides * 2)) * Math.PI * 2;
			const r = 0.56 * t * (i % 2 ? 0.955 : 1);
			return [
				Math.sin(a) * r,
				top - 0.23 * t * t - (i % 2 ? 0 : 0.02 * t) - inset,
				Math.cos(a) * r
			];
		}),
		shade: inset ? 0.5 : 1
	});
	s.loft(rows.map((t) => ring(t, 0)));
	return s.loft([...rows].reverse().map((t) => ring(t, 0.004)));
}

export function phone(): Shape {
	return new Shape()
		.with(PAINT.black, [B.handR, 0, 0])
		.box([0.186, 0.745, -0.052], [0.074, 0.15, 0.009])
		.with(PAINT.glass, [B.handR, 0, 0])
		.box([0.186, 0.745, -0.0585], [0.066, 0.14, 0.006]);
}

export function camera(): Shape {
	const s = new Shape().with(PAINT.black, [B.handR, 0, 0]);
	s.box([0.11, 0.74, -0.02], [0.13, 0.06, 0.09]);
	return s.tube(
		[
			[0.12, 0.72, -0.02],
			[0.12, 0.64, -0.02]
		],
		0.035,
		8
	);
}

export function backpack(fine: boolean): Shape {
	const s = new Shape().with(PAINT.bag, CHEST);
	const sides = fine ? 10 : 6;
	const band = (y: number, rx: number, rz: number, z: number): Ring => ({
		points: oval([0, y, z], rx, rz, sides, 3)
	});
	s.loft([
		band(0.98, 0.09, 0.04, 0.17),
		band(0.99, 0.145, 0.085, 0.185),
		band(1.16, 0.15, 0.1, 0.2),
		band(1.34, 0.14, 0.085, 0.185),
		band(1.43, 0.09, 0.05, 0.165),
		band(1.44, 0.02, 0.02, 0.16)
	]);
	if (!fine) return s;
	for (const x of [0.11, -0.11])
		s.tube(
			[
				[x, 1.42, 0.12],
				[x, 1.47, 0.03],
				[x, 1.4, -0.105],
				[x * 1.1, 1.22, -0.122],
				[x * 1.5, 1.08, 0.02]
			],
			0.014,
			4
		);
	return s;
}

/** A bag at the left hip on a strap over the right shoulder. */
export function satchel(fine: boolean): Shape {
	const s = new Shape().with(PAINT.bag, [B.hips, B.chest, 0.4]);
	s.box([-0.225, 0.95, 0.03], [0.09, 0.22, 0.28]);
	if (fine)
		s.tube(
			[
				[-0.2, 1.05, 0.03],
				[-0.1, 1.25, -0.13],
				[0.09, 1.46, -0.06],
				[0.1, 1.48, 0.05],
				[-0.06, 1.25, 0.13],
				[-0.2, 1.05, 0.05]
			],
			0.012,
			4
		);
	return s;
}

/** A paper bag from one of the shops, in the left hand. */
export function shopping(): Shape {
	const hand: Hold = [B.foreL, B.handL, 0.5];
	const s = new Shape().with(PAINT.accent, hand);
	s.box([-0.2, 0.49, 0], [0.12, 0.34, 0.3]);
	return s.with(PAINT.bag, hand).tube(
		[
			[-0.2, 0.66, 0.07],
			[-0.195, 0.79, 0],
			[-0.2, 0.66, -0.07]
		],
		0.005,
		3
	);
}

/** A trolley case that rolls behind the left hand. */
export function suitcase(fine: boolean): Shape {
	const s = new Shape().with(PAINT.bag, PROP);
	const lean = new Shape().with(PAINT.bag, PROP);
	const [w, h, d] = [0.38, 0.56, 0.24];
	lean.box([0, h / 2 + 0.06, 0], [w, h, d]);
	lean.with(PAINT.black).tube(
		[
			[-0.11, h, 0.06],
			[-0.11, 1.02, 0.06],
			[0.11, 1.02, 0.06],
			[0.11, h, 0.06]
		],
		0.009,
		4
	);
	if (fine) for (const x of [-0.15, 0.15]) lean.wheel([x, 0.045, 0.08], 0.03, 0.016, 8);
	const [c, k] = [Math.cos(-0.5), Math.sin(-0.5)];
	for (const o of lean.corners) {
		const tip = (v: V3): V3 => [v[0], v[1] * c + v[2] * k, -v[1] * k + v[2] * c];
		const p = tip(o.p);
		s.corners.push({ ...o, p: [p[0] - 0.24, p[1] + 0.03, 0.82 - p[2] * 1], n: tip(o.n) });
	}
	for (const o of s.corners) o.n = [o.n[0], o.n[1], -o.n[2]];
	// Mirrored in depth, so every face is turned over again.
	for (let i = 0; i < s.corners.length; i += 3)
		[s.corners[i + 1], s.corners[i + 2]] = [s.corners[i + 2]!, s.corners[i + 1]!];
	return s;
}

export function pram(fine: boolean): Shape {
	const s = new Shape().with(PAINT.bag, PROP);
	const sides = fine ? 12 : 7;
	const tub = (y: number, rx: number, rz: number, z: number): Ring => ({
		points: oval([0, y, z], rx, rz, sides, 2.8)
	});
	s.loft([
		tub(0.52, 0.12, 0.28, -0.82),
		tub(0.56, 0.17, 0.36, -0.82),
		tub(0.8, 0.2, 0.42, -0.82),
		tub(0.81, 0.17, 0.38, -0.82),
		tub(0.7, 0.12, 0.3, -0.82),
		tub(0.69, 0, 0, -0.82)
	]);
	// The hood is a quarter of a ball over the head end, which is towards whoever pushes.
	const rows = fine ? 6 : 3;
	s.with(PAINT.accent);
	s.loft(
		Array.from({ length: rows + 1 }, (_, r): Ring => {
			const a = (r / rows) * Math.PI * 0.62;
			return {
				points: Array.from({ length: 9 }, (_, i): V3 => {
					const b = (i / 8) * Math.PI;
					return [
						-Math.cos(b) * 0.21,
						0.8 + Math.sin(b) * Math.sin(a) * 0.33,
						-0.72 + Math.sin(b) * Math.cos(a) * 0.36
					];
				})
			};
		}),
		false
	);
	s.with(PAINT.black);
	for (const x of [-0.2, 0.2]) {
		s.tube(
			[
				[x, 0.98, -0.4],
				[x, 0.72, -0.56],
				[x, 0.24, -1.12]
			],
			0.012,
			4
		);
		s.tube(
			[
				[x, 0.6, -0.95],
				[x, 0.24, -0.52]
			],
			0.012,
			4
		);
		for (const z of [-1.12, -0.52]) s.wheel([x * 1.2, 0.14, z], 0.125, 0.018, fine ? 12 : 7);
	}
	return s.tube(
		[
			[-0.2, 0.98, -0.4],
			[0.2, 0.98, -0.4]
		],
		0.014,
		5
	);
}

export function wheelchair(fine: boolean): Shape {
	const s = new Shape().with(PAINT.black, PROP);
	s.box([0, 0.5, 0.0], [0.42, 0.05, 0.42]);
	s.box([0, 0.74, 0.21], [0.42, 0.42, 0.03]);
	s.box([0, 0.12, -0.46], [0.34, 0.02, 0.16]);
	const sides = fine ? 18 : 9;
	s.with(PAINT.steel);
	for (const x of [-0.27, 0.27]) {
		s.wheel([x, 0.3, 0.1], 0.285, 0.014, sides);
		s.wheel([x * 0.86, 0.075, -0.3], 0.06, 0.016, 8);
		s.tube(
			[
				[x * 0.8, 0.7, -0.2],
				[x * 0.8, 0.7, 0.2],
				[x * 0.8, 0.98, 0.24],
				[x * 0.8, 0.98, 0.34]
			],
			0.012,
			4
		);
		s.tube(
			[
				[x * 0.8, 0.7, -0.2],
				[x * 0.8, 0.14, -0.42]
			],
			0.012,
			4
		);
		if (!fine) continue;
		for (let k = 0; k < 6; k++) {
			const a = (k / 6) * Math.PI;
			const [c, q] = [Math.cos(a) * 0.28, Math.sin(a) * 0.28];
			s.tube(
				[
					[x, 0.3 + q, 0.1 + c],
					[x, 0.3 - q, 0.1 - c]
				],
				0.003,
				3,
				false
			);
		}
	}
	return s;
}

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
