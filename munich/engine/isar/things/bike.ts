// A bicycle its rider has left: spokes, chain, mudguards and a stand close by, two rings and a
// frame down the path.
import { coat, type Coat, Form, hoop, type V3 } from './form';
import { IRON, RUBBER, ZINC } from './street';

/** The frame takes the thing's own colour. */
const PAINT = coat(0xffffff, 0.4, 1);
const [BACK, FRONT, R]: [V3, V3, number] = [[-0.52, 0.34, 0], [0.54, 0.34, 0], 0.32];
const [SEAT, HEAD, CRANK]: [V3, V3, V3] = [
	[-0.2, 0.83, 0],
	[0.36, 0.82, 0],
	[-0.08, 0.29, 0]
];
const FORK: V3 = [0.385, 0.74, 0];
const BAR: V3 = [0.33, 1.0, 0];

/** A bent rod through some points: how thick it is, of what, and with how many sides. */
type Rod = readonly [points: readonly V3[], thick: number, how: Coat, sides?: number];
const stay = (z: number): Rod[] => [
	[[[SEAT[0], SEAT[1] - 0.06, 0], [BACK[0], BACK[1], z], CRANK], 0.009, PAINT, 3],
	[
		[
			[FORK[0], FORK[1], z * 0.6],
			[FRONT[0], FRONT[1], z]
		],
		0.011,
		PAINT,
		3
	]
];
const FRAME: readonly Rod[] = [
	[[SEAT, HEAD], 0.015, PAINT],
	[[HEAD, CRANK, SEAT], 0.017, PAINT],
	...stay(-0.055),
	...stay(0.055),
	[[FORK, BAR], 0.014, ZINC],
	[
		[[0.16, 0.98, -0.28], [0.3, 1.02, -0.2], BAR, [0.3, 1.02, 0.2], [0.16, 0.98, 0.28]],
		0.012,
		ZINC
	],
	[[SEAT, [-0.225, 0.93, 0]], 0.013, ZINC]
];
const grip = (z: number): Rod => [
	[
		[0.16, 0.98, z],
		[0.05, 0.965, z]
	],
	0.017,
	RUBBER
];
/** Over a wheel, from one angle to another. */
const guard = ([x, y]: V3, from: number, to: number): Rod => [
	Array.from({ length: 9 }, (_, i): V3 => {
		const a = from + ((to - from) * i) / 8;
		return [x + Math.cos(a) * 0.362, y + Math.sin(a) * 0.362, 0];
	}),
	0.017,
	IRON,
	3
];
const rod = (a: V3, b: V3, thick: number, how: Coat, sides: number): Rod => [
	[a, b],
	thick,
	how,
	sides
];
/** Grips, the chain, both pedals, the mudguards and the stand it leans on. */
const FITTINGS: readonly Rod[] = [
	grip(-0.28),
	grip(0.28),
	rod([-0.08, 0.38, 0.05], [-0.52, 0.375, 0.05], 0.005, IRON, 3),
	rod([-0.08, 0.2, 0.05], [-0.52, 0.305, 0.05], 0.005, IRON, 3),
	rod([-0.08, 0.29, 0.05], [0.02, 0.15, 0.09], 0.011, ZINC, 4),
	rod([-0.08, 0.29, -0.05], [-0.18, 0.43, -0.09], 0.011, ZINC, 4),
	guard(BACK, 0.1, 2.9),
	guard(FRONT, 0.9, 2.7),
	rod([-0.44, 0.31, 0.05], [-0.4, 0.01, 0.17], 0.009, ZINC, 4)
];

function wheel(f: Form, [x, y]: V3, near: boolean): void {
	f.tube(hoop(R, near ? 22 : 10, x, y), 0.019, RUBBER, near ? 5 : 3, true);
	if (!near) return;
	f.tube(hoop(R - 0.026, 22, x, y), 0.009, ZINC, 3, true);
	for (let k = 0; k < 9; k++) {
		const a = (k / 9) * Math.PI;
		const [c, s] = [Math.cos(a) * (R - 0.03), Math.sin(a) * (R - 0.03)];
		const spoke: V3[] = [
			[x - c, y - s, 0.012],
			[x + c, y + s, -0.012]
		];
		f.tube(spoke, 0.0016, ZINC, 3);
	}
	const hub: V3[] = [
		[x, y, -0.06],
		[x, y, 0.06]
	];
	f.tube(hub, 0.018, ZINC, 5);
}

/** A town bicycle on its stand, front wheel to +x. */
export function bike(near: boolean): Form {
	const f = new Form();
	for (const at of [BACK, FRONT]) wheel(f, at, near);
	for (const [points, thick, how, sides] of near ? [...FRAME, ...FITTINGS] : FRAME)
		f.tube([...points], thick, how, sides ?? (near ? 5 : 3));
	f.box([-0.25, 0.93, 0], [0.25, 0.05, 0.14], RUBBER);
	if (!near) return f;
	f.tube(hoop(0.09, 12, CRANK[0], CRANK[1], 0.05), 0.008, IRON, 3, true);
	f.box([0.02, 0.14, 0.12], [0.09, 0.02, 0.08], RUBBER);
	f.box([-0.18, 0.42, -0.12], [0.09, 0.02, 0.08], RUBBER);
	// A rack behind and a light.
	f.box([-0.55, 0.735, 0], [0.36, 0.015, 0.13], IRON);
	f.box([0.41, 0.8, 0], [0.05, 0.06, 0.06], ZINC);
	return f;
}
