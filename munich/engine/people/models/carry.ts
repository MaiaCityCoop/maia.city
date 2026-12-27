// What people have with them: bags, phones, umbrellas, prams and wheelchairs, and their dogs.
// Things in a hand hang on its bone; things that stand on the ground hang on the prop bone.
import { isMeasured } from '../measured';
import { satchelBehind } from '../measured/bags';
import { B } from '../motion/bones';
import { PAINT } from './body';
import { trunkHold } from './grow/holds';
import { type Fine, MARKS, PRINTED } from './paint';
import { type Hold, oval, type Ring, Shape, type V3 } from './shape';
import { PLAINLY, standsAside, strap, type Wearer } from './strap';

export { dog } from './dog';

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
	// The measured hand is slimmer: there it lies closer to the thumb and further into the fingers.
	const [x, y, z] = isMeasured() ? [0.166, 0.757, -0.041] : [0.186, 0.745, -0.052];
	return new Shape()
		.with(PAINT.black, [B.handR, 0, 0])
		.box([x, y, z], [0.074, 0.15, 0.009])
		.with(PAINT.glass, [B.handR, 0, 0])
		.box([x, y, z - 0.0065], [0.066, 0.14, 0.006]);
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

/** From the chest back to the foot of the bag, close along the clothes under the arm. */
const aroundSide = (who: Wearer, way: number): { p: V3; out: V3 }[] => [
	...(
		[
			[1.1, -0.06, -0.8],
			[1.085, -0.02, -0.3],
			[1.07, 0.02, 0],
			[1.055, 0.06, 0.3]
		] as const
	).map(([y, z, turned]) => ({
		p: [way * (standsAside(who, y, z, 0.012) + 0.004), y, z] as V3,
		out: [way, 0, turned] as V3
	})),
	{ p: [way * 0.135, 1.04, 0.13], out: [way * 0.7, 0, 0.7] }
];

/** Lies on the back with its weight in the lower half: main bag, a pocket on it, a handle. */
export function backpack(fine: Fine, who: Wearer = PLAINLY): Shape {
	const s = new Shape().with(PAINT.bag, CHEST);
	const close = fine === 'closest';
	const sides = close ? 14 : fine ? 8 : 6;
	const band = (y: number, rx: number, rz: number, z: number, shade = 1): Ring => ({
		points: oval([0, y, z], rx, rz, sides, 3.2),
		shade
	});
	s.loft([
		...(close ? [band(0.985, 0.08, 0.04, 0.165, 0.4)] : []),
		band(0.99, 0.13, 0.08, 0.178, 0.6),
		band(1.03, 0.148, 0.098, 0.19, 0.85),
		band(1.14, 0.15, 0.1, 0.19),
		band(1.28, 0.144, 0.086, 0.176),
		band(1.38, 0.128, 0.066, 0.158),
		...(close ? [band(1.435, 0.09, 0.044, 0.142)] : []),
		band(1.45, 0.03, 0.015, 0.135)
	]);
	s.loft([
		...(close ? [band(1.015, 0.08, 0.03, 0.262, 0.5)] : []),
		band(1.03, 0.112, 0.04, 0.268, 0.8),
		...(close ? [band(1.13, 0.114, 0.04, 0.268)] : []),
		band(1.2, 0.1, 0.03, 0.254),
		band(1.215, 0.05, 0.01, 0.25)
	]);
	if (!fine) return s;
	s.with(PAINT.black, CHEST);
	// From the chest it runs back under the arm to the foot of the bag.
	const [side, broad] = [
		who.sex === 'woman' ? 0.158 : 0.172,
		{ light: 0, over: 0.02, padded: 0.035 }
	];
	const under = (x: number) => {
		const [way, out] = [Math.sign(x), side + broad[who.under]];
		if (isMeasured()) return aroundSide(who, way);
		return [
			{ p: [way * out, 1.085, -0.02] as V3, out: [way, 0, -0.3] as V3 },
			{ p: [way * (out - 0.005), 1.055, 0.06] as V3, out: [way, 0, 0.3] as V3 },
			{ p: [way * 0.135, 1.04, 0.13] as V3, out: [way * 0.7, 0, 0.7] as V3 }
		];
	};
	for (const x of [0.105, -0.105])
		strap(
			s,
			[
				[x, 1.42, false],
				[x * 1.05, 1.484, false],
				[x * 1.05, 1.484, true],
				[x * 1.08, 1.4, true],
				[x * 1.2, 1.28, true],
				[x * 1.42, 1.14, true]
			],
			0.0165,
			who,
			{
				steps: close ? 4 : 2,
				tail: under(x),
				...(isMeasured() && { holds: (p: V3) => (p[2] > 0.09 ? CHEST : trunkHold(p)) })
			}
		);
	if (!close) return s;
	return s.tube(
		[
			[-0.03, 1.44, 0.13],
			[0, 1.475, 0.128],
			[0.03, 1.44, 0.13]
		],
		0.006,
		4
	);
}

/** A soft bag at the left hip on a strap over the right shoulder. */
export function satchel(fine: Fine, who: Wearer = PLAINLY): Shape {
	if (isMeasured()) return satchelBehind(fine, who);
	const s = new Shape().with(PAINT.bag, [B.hips, B.chest, 0.4]);
	const close = fine === 'closest';
	const sides = close ? 14 : fine ? 9 : 6;
	const band = (y: number, rx: number, rz: number, shade = 1): Ring => ({
		points: oval([-0.232 - (1.06 - y) * 0.06, y, 0.02], rx, rz, sides, 3),
		shade
	});
	s.loft([
		band(0.822, 0.02, 0.09, 0.4),
		band(0.83, 0.042, 0.125, 0.7),
		band(0.87, 0.05, 0.137),
		band(0.95, 0.044, 0.13),
		band(1.02, 0.026, 0.118),
		band(1.04, 0.012, 0.11, 0.6)
	]);
	if (!fine) return s;
	// The flap, and what closes it.
	s.box([-0.283, 0.93, 0.02], [0.006, 0.085, 0.23]);
	s.with(PAINT.steel).box([-0.288, 0.898, 0.02], [0.005, 0.016, 0.022]);
	s.with(PAINT.bag, [B.chest, B.hips, 0.4]);
	strap(
		s,
		[
			[-0.165, 1.02, true],
			[-0.11, 1.13, true],
			[-0.04, 1.25, true],
			[0.04, 1.37, true],
			[0.116, 1.466, true],
			[0.116, 1.47, false],
			[0.04, 1.39, false],
			[-0.05, 1.24, false],
			[-0.12, 1.12, false],
			[-0.165, 1.02, false]
		],
		0.011,
		who,
		{
			ends: [
				[-0.236, 1.0, -0.075],
				[-0.236, 1.0, 0.115]
			],
			steps: close ? 4 : 2,
			holds: (p) => (p[0] < -0.2 ? [B.hips, B.chest, 0.4] : trunkHold(p))
		}
	);
	return s;
}

/** A paper bag from one of the shops, in the left hand. */
export function shopping(): Shape {
	const hand: Hold = [B.foreL, B.handL, 0.5];
	const s = new Shape().with(PAINT.accent, hand).marked(PRINTED / MARKS);
	const [x, top] = [-0.205, 0.665];
	const ring = (y: number, w: number, d: number, shade: number): Ring => ({
		points: (
			[
				[-w, d],
				[w, d],
				[w, -d],
				[-w, -d]
			] as const
		).map(([a, b]): V3 => [x + a, y, b]),
		shade
	});
	// Paper stands stiff, wider at the bottom, and is open above.
	const side = (a: Ring, b: Ring) => {
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4;
			s.quad(a.points[i]!, a.points[j]!, b.points[j]!, b.points[i]!);
		}
	};
	side(ring(0.31, 0.055, 0.145, 1), ring(top, 0.045, 0.15, 1));
	s.with(PAINT.black, hand);
	const lid = ring(top - 0.02, 0.044, 0.148, 1).points;
	s.quad(lid[0]!, lid[1]!, lid[2]!, lid[3]!);
	for (const off of [0.03, -0.03])
		s.with(PAINT.bag, hand).tube(
			[
				[x + off, top, 0.05],
				[x + off * 0.4, 0.78, 0.022],
				[x + off * 0.4, 0.78, -0.022],
				[x + off, top, -0.05]
			],
			0.0035,
			3
		);
	return s;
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
