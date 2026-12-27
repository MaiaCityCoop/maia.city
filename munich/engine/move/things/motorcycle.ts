// A naked road motorcycle with a flat twin engine, drawn from the proportions such machines share
// and no maker's marks: wheelbase 1.51 m, seat at 82 cm. Seen from the saddle: bars, clocks, tank.
import { type P3, Shape } from '../../traffic/models/shape';
import { MAKES } from '../makes';
import { scale } from './dial';
import { gripping } from './hands';
import { type Glazed, mirror } from './mirror';

const FRONT: P3 = [0, 0.31, 0.755];
const REAR: P3 = [0, 0.31, -0.755];
/** The steering head, about which bars, lamp and fork turn. */
export const HEAD: P3 = [0, 0.86, 0.43];

export function motorcycleShape(fine: 0 | 1): Shape {
	const s = new Shape();
	const n = fine ? 7 : 14;
	wheel(s, FRONT, 0.31, 0.055, 'front', fine);
	wheel(s, REAR, 0.31, 0.082, 'wheel', fine);
	engine(s, n);
	body(s, n);
	front(s, n, fine);
	return s;
}

function wheel(s: Shape, c: P3, r: number, wide: number, motion: 'front' | 'wheel', fine: 0 | 1) {
	const n = fine ? 14 : 30;
	// Across the tyre, from one flank over the tread to the other.
	const cut = [
		[-0.72, r - 0.115],
		[-1, r - 0.07],
		[-0.62, r - 0.018],
		[0, r],
		[0.62, r - 0.018],
		[1, r - 0.07],
		[0.72, r - 0.115]
	] as const;
	const ring = (across: readonly (readonly [number, number])[]) =>
		across.map(([x, k]) =>
			Array.from({ length: n + 1 }, (_, i): P3 => {
				const t = ((i % n) / n) * Math.PI * 2;
				return [c[0] + x * wide, c[1] + Math.sin(t) * k, c[2] + Math.cos(t) * k];
			})
		);
	s.of('tyre', motion, c).grid(ring(cut));
	s.of('rim', motion, c).grid(
		ring([
			[0.72, r - 0.115],
			[0.6, r - 0.135],
			[-0.6, r - 0.135],
			[-0.72, r - 0.115]
		])
	);
	for (let i = 0; i < 5; i++)
		for (const d of [-0.13, 0.13]) {
			const t = (i / 5) * Math.PI * 2 + d;
			const at = (k: number, u: number): P3 => [
				c[0],
				c[1] + Math.sin(u) * k,
				c[2] + Math.cos(u) * k
			];
			s.bar(at(0.045, t + d), at(r - 0.13, t), 0.013, 0.01, 5);
		}
	s.bar([c[0] - 0.06, c[1], c[2]], [c[0] + 0.06, c[1], c[2]], 0.05, 0.05, 12, true);
	const discs = motion === 'front' ? [-0.085, 0.085] : [0.1];
	s.of('steel', motion, c);
	for (const x of discs)
		s.bar([c[0] + x - 0.0025, c[1], c[2]], [c[0] + x + 0.0025, c[1], c[2]], 0.15, 0.15, 24, true);
}

function engine(s: Shape, n: number): void {
	s.of('steel').egg([0, 0.4, 0.06], [0.15, 0.17, 0.24], n, 8, 2);
	for (const x of [-1, 1]) {
		// The two cylinders stick out into the wind.
		s.of('grey').bar([x * 0.12, 0.42, 0.1], [x * 0.3, 0.44, 0.1], 0.085, 0.09, n, true);
		s.of('steel').egg([x * 0.335, 0.445, 0.1], [0.055, 0.075, 0.09], n, 6, 1.6);
		s.of('chrome')
			.bar([x * 0.3, 0.38, 0.16], [x * 0.2, 0.24, 0.2], 0.021, 0.021, 8)
			.bar([x * 0.2, 0.24, 0.2], [x * 0.13, 0.2, -0.3], 0.021, 0.021, 8);
		s.of('plastic').bar([x * 0.2, 0.3, -0.16], [x * 0.3, 0.3, -0.16], 0.014, 0.014, 6, true);
	}
	s.of('chrome').bar([-0.13, 0.2, -0.3], [-0.19, 0.36, -0.86], 0.03, 0.055, 14, true);
	s.of('steel')
		.bar([0.06, 0.34, -0.1], [0.1, 0.31, -0.755], 0.04, 0.034, 8, true)
		.bar([0.08, 0.66, 0.36], [0.1, 0.5, -0.2], 0.018, 0.018, 6)
		.bar([-0.08, 0.66, 0.36], [-0.1, 0.5, -0.2], 0.018, 0.018, 6)
		.bar([0.09, 0.62, -0.1], [0.08, 0.76, -0.66], 0.015, 0.013, 6)
		.bar([-0.09, 0.62, -0.1], [-0.08, 0.76, -0.66], 0.015, 0.013, 6);
}

function body(s: Shape, n: number): void {
	s.of('paint').egg([0, 0.86, 0.12], [0.165, 0.135, 0.29], n + 2, 10, 1.45);
	s.of('chrome').bar([0, 0.985, 0.16], [0, 1, 0.16], 0.036, 0.034, 14, true);
	s.of('leather')
		.egg([0, 0.81, -0.28], [0.145, 0.055, 0.24], n, 6, 1.8)
		.egg([0, 0.85, -0.58], [0.12, 0.05, 0.19], n, 6, 1.8);
	s.of('paint').egg([0, 0.8, -0.78], [0.09, 0.045, 0.13], n, 5, 1.7);
	s.of('taillight').box([-0.055, 0.795, -0.925], [0.055, 0.825, -0.905]);
	s.of('plastic')
		.bar([0, 0.78, -0.84], [0, 0.55, -1], 0.03, 0.022, 6)
		.bar([-0.12, 0.7, -0.92], [0.12, 0.7, -0.92], 0.008, 0.008, 5);
	s.of('left').egg([0.13, 0.7, -0.92], [0.025, 0.018, 0.02], 8, 5);
	s.of('right').egg([-0.13, 0.7, -0.92], [0.025, 0.018, 0.02], 8, 5);
	s.of('plate').quad(
		[-0.1, 0.46, -1.01],
		[-0.1, 0.62, -1],
		[0.1, 0.62, -1],
		[0.1, 0.46, -1.01],
		[
			[1, 0],
			[1, 1],
			[0, 1],
			[0, 0]
		]
	);
}

/** Where the speed is read: the left clock's middle, and it leans back by 45 degrees. */
export const CLOCK = { left: 0.062, up: 1.0345, ahead: 0.4655 } as const;

/** The mirrors, set for the rider's eye. */
const GLASS: Omit<Glazed, 'at'> = {
	...{ eye: MAKES.motorcycle.eye, half: [0.062, 0.043], square: 1.8, deep: 0.03, bend: 0.06 },
	...{ motion: 'fork', pivot: HEAD }
};

/** All that turns with the bars. */
function front(s: Shape, n: number, fine: 0 | 1): void {
	const of = (stuff: Parameters<Shape['of']>[0]) => s.of(stuff, 'fork', HEAD);
	for (const x of [-0.1, 0.1]) {
		of('steel').bar([x, 0.31, 0.755], [x, 0.62, 0.59], 0.028, 0.028, n);
		of('chrome').bar([x, 0.6, 0.6], [x, 0.97, 0.42], 0.021, 0.021, n);
	}
	of('plastic')
		.bar([-0.12, 0.94, 0.43], [0.12, 0.94, 0.43], 0.022, 0.022, 8, true)
		.egg([0, 0.63, 0.74], [0.06, 0.02, 0.17], n, 5, 1.6);
	of('plastic').egg([0, 0.86, 0.58], [0.1, 0.1, 0.085], n + 2, 8);
	of('headlight').egg([0, 0.86, 0.62], [0.085, 0.085, 0.055], n + 2, 8);
	// Two round clocks, tipped to the eye.
	for (const x of [-0.062, 0.062]) {
		of('plastic').bar([x, 1, 0.5], [x, 1.03, 0.47], 0.055, 0.052, n + 2, true);
		of('glass').bar([x, 1.03, 0.47], [x, 1.032, 0.468], 0.046, 0.046, n + 2, true);
		// The plane of the clock leans back by half a right angle.
		const at = (right: number, up: number): P3 => [
			x - right,
			CLOCK.up + 0.002 + up * Math.SQRT1_2,
			CLOCK.ahead - 0.002 + up * Math.SQRT1_2
		];
		if (!fine) scale(s, at, 0.036, x > 0 ? 99 : 19, 'fork', HEAD);
	}
	for (const x of [-1, 1]) {
		of('chrome')
			.bar([0, 0.99, 0.4], [x * 0.16, 1.02, 0.4], 0.0115, 0.0115, 8)
			.bar([x * 0.16, 1.02, 0.4], [x * 0.27, 1.07, 0.35], 0.0115, 0.0115, 8);
		of('plastic').bar([x * 0.27, 1.07, 0.35], [x * 0.41, 1.065, 0.29], 0.0165, 0.0175, 10, true);
		of('steel').bar([x * 0.27, 1.065, 0.38], [x * 0.41, 1.06, 0.35], 0.006, 0.005, 5, true);
		of('chrome').bar([x * 0.25, 1.07, 0.36], [x * 0.32, 1.24, 0.35], 0.006, 0.006, 6);
		mirror(s, { ...GLASS, at: [x * 0.34, 1.27, 0.34] }, n * 2);
		if (!fine)
			of(x > 0 ? 'left' : 'right').egg([x * 0.19, 0.84, 0.52], [0.026, 0.018, 0.022], 8, 5);
	}
}

/** Who sits on it: a rider in dark cloth and a helmet; from the own eyes only arms and legs. */
export function riderShape(own: boolean): Shape {
	const s = new Shape();
	for (const x of [-1, 1]) {
		const shoulder: P3 = [x * 0.2, 1.4, -0.16];
		const elbow: P3 = [x * 0.38, 1.17, 0.06];
		if (!own) s.of('shirt').bar(shoulder, elbow, 0.062, 0.05, 18, true);
		// Gloves round the grips: up is the back of the hand, inward the thumb, ahead the fingers.
		const grip = { at: [x * 0.34, 1.0675, 0.32] as P3, out: [0, 0.94, -0.34] as P3 };
		gripping(
			s,
			{ ...grip, along: [-x * 0.92, 0.01, 0.39], away: [0, 0.34, 0.94] },
			elbow,
			'leather',
			0.004
		);
		const knee: P3 = [x * 0.24, 0.8, 0.14];
		s.of('trousers')
			.bar([x * 0.1, 0.88, -0.28], knee, 0.09, 0.068, 16, true)
			.bar(knee, [x * 0.24, 0.4, -0.14], 0.066, 0.046, 16, true);
		s.of('leather').egg([x * 0.25, 0.33, -0.1], [0.045, 0.05, 0.13], 9, 6, 1.5);
	}
	if (own) return s;
	s.of('shirt').egg([0, 1.17, -0.24], [0.2, 0.32, 0.14], 32, 20, 1.4);
	// Whoever sits behind has the helmet half a metre before the eye: it has to be round.
	s.of('leather').egg([0, 1.62, -0.1], [0.125, 0.145, 0.15], 44, 30, 1.1);
	s.of('steel').bar([-0.06, 1.505, -0.15], [0.06, 1.505, -0.15], 0.012, 0.012, 10, true);
	s.of('glass').egg([0, 1.62, -0.03], [0.1, 0.055, 0.095], 28, 14, 1.3);
	s.of('shirt').bar([0, 1.4, -0.17], [0, 1.52, -0.12], 0.075, 0.062, 18, true);
	return s;
}
