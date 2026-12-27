// A twelve metre low-floor city bus in the blue of the city's transport company.
import { ALL_LINES, FEW_LINES } from './body';
import { type Patch, points as corners } from './bodies';
import { onEnd } from './panels';
import { centred, CoachSkin } from './coach';
import { SIZE } from '../sim/kinds';
import { type P3, Shape, type Stuff } from './shape';
import { wheel } from './wheel';

const { length, width, nose, base, wheel: radius } = SIZE.bus;
const H = length / 2;
/** Doors on the right, metres behind the front. */
const DOORS: [number, number][] = [
	[0.55, 1.8],
	[5.05, 6.35],
	[9.75, 10.95]
];

const skin = new CoachSkin({
	length,
	width,
	wheel: radius,
	axles: [nose, nose + base],
	sill: 0.3,
	pane: [1.08, 2.5],
	roof: [2.86, 2.95],
	lean: 0.05,
	ends: [0.4, 0.25],
	round: [3.4, 6],
	nose: [
		[0.3, 2.95],
		[0.24, 2.93],
		[0.12, 2.86],
		[0.06, 2.72],
		[0.05, 2.5],
		[0.03, 1.8],
		[0.01, 1.08],
		[0, 0.95],
		[0.03, 0.4],
		[0.07, 0.3]
	],
	tail: [
		[0.2, 2.95],
		[0.16, 2.93],
		[0.08, 2.86],
		[0.05, 2.72],
		[0.04, 2.5],
		[0.03, 1.8],
		[0.02, 1.08],
		[0, 0.95],
		[0.03, 0.42],
		[0.08, 0.34]
	],
	bands: ['plastic', 'blue', 'pane', 'blue', 'white']
});

const wide = (w: number, y0: number, y1: number): Patch => [
	[0, y0],
	[w, y0],
	[w, y1],
	[0, y1]
];

const LAMPS: [Stuff, 0 | 1, Patch][] = [
	['headlight', 0, corners('0.66 0.63, 1.15 0.65, 1.14 0.83, 0.72 0.8')],
	['left', 0, corners('0.7 0.53, 0.98 0.54, 0.98 0.575, 0.7 0.57')],
	['taillight', 1, corners('1.05 0.8, 1.2 0.8, 1.2 1.5, 1.05 1.5')],
	['left', 1, corners('1.05 1.52, 1.2 1.52, 1.2 1.72, 1.05 1.72')]
];
const BOARD: Patch = corners('-0.85 2.56, 0.85 2.56, 0.85 2.82, -0.85 2.82');

export function bus(fine: 0 | 1 | 2 | 3): Shape {
	const shape = new Shape();
	const lines = fine < 2 ? ALL_LINES : FEW_LINES;
	skin.half(shape, skin.stations(Math.min(fine, 2) as 0 | 1 | 2), lines, [10, 4, 2, 1][fine]!);
	for (const [stuff, end, patch] of LAMPS)
		onEnd(shape.of(stuff), skin, end, patch, end ? [2, 2] : fine ? [2, 1] : [6, 2], 0.012, 'own');
	if (fine < 3)
		for (const axle of [nose, nose + base]) {
			const at = { x: width / 2 - 0.03, y: radius, z: H - axle, r: radius, width: 0.28 };
			const motion = axle === nose ? 'front' : 'wheel';
			wheel(shape, { ...at, rim: 0.6, spokes: 8, motion }, fine as 0 | 1 | 2);
		}
	if (fine === 0) half(shape);
	shape.mirror({ left: 'right' });
	centred(shape.of('display'), skin, BOARD, 0.03);
	if (fine < 3) whole(shape, fine as 0 | 1 | 2);
	return shape;
}

/** What the left and the right side share. */
function half(shape: Shape): void {
	onEnd(shape.of('inside'), skin, 0, wide(0.6, 0.4, 0.55), [5, 1], 0.006);
	onEnd(shape.of('plate'), skin, 0, wide(0.26, 0.58, 0.69), [3, 1], 0.014, true);
	onEnd(shape.of('plate'), skin, 1, wide(0.26, 0.72, 0.83), [3, 1], 0.014, true);
	// The lid over the engine with its louvres, and the window above it.
	onEnd(shape.of('blue'), skin, 1, wide(1, 1.06, 1.72), [4, 3], 0.012);
	for (let i = 0; i < 7; i++)
		onEnd(
			shape.of('inside'),
			skin,
			1,
			wide(0.62, 1.14 + i * 0.062, 1.17 + i * 0.062),
			[3, 1],
			0.016
		);
	onEnd(shape.of('inside'), skin, 1, wide(1, 1.055, 1.062), [4, 1], 0.015);
	// Mirrors hang forward from the roof like feelers.
	const z = H - 0.12;
	shape.of('plastic').bar([1.16, 2.72, z], [1.34, 2.66, z + 0.24], 0.022, 0.022, 5);
	shape.bar([1.34, 2.66, z + 0.24], [1.36, 2.36, z + 0.22], 0.022, 0.022, 5);
	shape.egg([1.37, 2.16, z + 0.2], [0.12, 0.21, 0.06], 8, 5, 1.8);
	// Two long wipers at rest, and the lines around the flap under the windscreen.
	const on = (x: number, y: number) => skin.onEnd(0, x, y, 0.025);
	shape.bar(on(0.04, 1.12), on(0.98, 1.17), 0.009, 0.008, 4);
	shape.bar(on(0.16, 1.03), on(0.5, 1.15), 0.012, 0.009, 4);
	const line = (x0: number, y0: number, x1: number, y1: number) =>
		onEnd(
			shape.of('inside'),
			skin,
			0,
			corners(`${x0} ${y0}, ${x1} ${y0}, ${x1} ${y1}, ${x0} ${y1}`),
			[4, 1],
			0.006
		);
	line(0, 0.93, 1.02, 0.938);
	line(0.6, 0.4, 0.608, 0.93);
	// Posts between the windows, the flap that opens over every other one, the skirt in panels.
	shape.of('inside');
	for (let u = 2.1, i = 0; u < length - 0.6; u += 1.42, i++) {
		const p = (du: number, y: number, out = 0.006) => skin.onSide(u + du, y, out);
		shape.quad(p(0, 1.1), p(0.035, 1.1), p(0.035, 1.8), p(0, 1.8));
		shape.quad(p(0, 1.8), p(0.035, 1.8), p(0.035, 2.48), p(0, 2.48));
		if (i % 2 && u + 1.42 < length)
			shape.quad(p(0.035, 2.13), p(1.42, 2.13), p(1.42, 2.15), p(0.035, 2.15));
		const axle = [nose, nose + base].some((a) => Math.abs(u - a) < radius + 0.12);
		if (!axle)
			shape.quad(
				p(0, 0.36, 0.003),
				p(0.008, 0.36, 0.003),
				p(0.008, 1.06, 0.003),
				p(0, 1.06, 0.003)
			);
	}
	const low = (u: number, y: number) => skin.onSide(u, y, 0.003);
	for (const [a, b] of [
		[0.6, nose - 0.62],
		[nose + 0.62, nose + base - 0.62],
		[nose + base + 0.62, length - 0.3]
	] as const)
		shape.quad(low(a, 0.62), low(b, 0.62), low(b, 0.628), low(a, 0.628));
}

function whole(shape: Shape, fine: 0 | 1 | 2): void {
	// Heating, batteries and hatches under covers on the roof.
	const cover = (u0: number, u1: number, w: number, h: number) =>
		shape
			.of('white')
			.egg([0, 2.93, H - (u0 + u1) / 2], [w, h, (u1 - u0) / 2], fine ? 8 : 12, fine ? 3 : 5, 3);
	cover(1.6, 4.4, 0.95, 0.13);
	cover(5, 8.4, 0.95, 0.13);
	cover(9.4, 11.2, 0.9, 0.12);
	if (fine === 2) return;
	const right = (u: number, y: number, out: number): P3 => {
		const p = skin.onSide(u, y, out);
		return [-p[0], p[1], p[2]];
	};
	for (const [a, b] of DOORS) {
		const leaf = (u0: number, u1: number, y0: number, y1: number, out: number) =>
			shape.quad(right(u1, y0, out), right(u0, y0, out), right(u0, y1, out), right(u1, y1, out));
		shape.of('plastic');
		leaf(a, b, 0.36, 1.1, 0.008);
		leaf(a, b, 1.1, 2.55, 0.008);
		shape.of('pane');
		const mid = (a + b) / 2;
		for (const [u0, u1] of [
			[a + 0.05, mid - 0.02],
			[mid + 0.02, b - 0.05]
		] as const) {
			leaf(u0, u1, 0.46, 1.1, 0.016);
			leaf(u0, u1, 1.1, 2.48, 0.016);
		}
	}
	// The line and where it goes, also beside the first door and at the back.
	shape.of('display');
	const uv: [number, number][] = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1]
	];
	shape.quad(
		right(3.3, 2.22, 0.016),
		right(2.05, 2.22, 0.016),
		right(2.05, 2.44, 0.016),
		right(3.3, 2.44, 0.016),
		uv
	);
}
