// A car and a bus from the driver's seat: dashboard, wheel, pillars, doors and roof, as much as the
// eye finds at the edge of the road. The road stays the picture; this is its frame.
import { BODY, type CarKind, FACE } from '../../traffic/models/bodies';
import { Skin } from '../../traffic/models/body';
import { type P3, Shape, type Stuff } from '../../traffic/models/shape';
import type { Make } from '../makes';
import { glowing, type Ink } from '../paint';
import { scale } from './dial';
import { mirror } from './mirror';

/** The steering wheel, round the origin and facing back along z; it is turned as a thing of its own. */
export function wheelShape(big: boolean): Shape {
	const s = new Shape();
	const [r, thick] = big ? [0.23, 0.015] : [0.182, 0.0155];
	const n = 36;
	const rows = Array.from({ length: 9 }, (_, k) =>
		Array.from({ length: n + 1 }, (_, i): P3 => {
			const [t, u] = [((i % n) / n) * Math.PI * 2, ((k % 8) / 8) * Math.PI * 2];
			const d = r + Math.cos(u) * thick;
			return [Math.cos(t) * d, Math.sin(t) * d, Math.sin(u) * thick];
		})
	);
	s.of('leather').grid(rows.slice().reverse());
	s.of('plastic').egg([0, -0.005, 0.02], [0.07, 0.062, 0.028], 14, 7, 1.9);
	for (const [x, y] of [
		[1, 0.05],
		[-1, 0.05],
		[0, -1]
	] as const) {
		const l = Math.hypot(x, y);
		s.of(big ? 'plastic' : 'grey').bar(
			[(x / l) * 0.05, (y / l) * 0.05, 0.018],
			[(x / l) * (r - 0.01), (y / l) * (r - 0.01), 0.004],
			0.017,
			0.011,
			8
		);
	}
	return s;
}

/** Where the driver finds speed and revs, over the wheel: left, up and ahead of the car's middle. */
export const clocksOf = (make: Make, big: boolean): P3 => [
	make.eye[0],
	make.eye[1] - 0.29,
	make.eye[2] + (big ? 0.72 : 0.74)
];
/** The dial of the speed: how far beside the clocks' middle, and the size of its scale. */
export const DIAL = { beside: 0.066, up: -0.004, before: -0.128, r: 0.034 } as const;

/** Two round scales and the small lit words between them. */
function dials(s: Shape, [x, y, z]: P3): void {
	for (const side of [1, -1])
		scale(
			s,
			(right, up) => [x + side * DIAL.beside - right, y + DIAL.up + up, z + DIAL.before + 0.001],
			DIAL.r,
			side > 0 ? 99 : 20
		);
	const line = (x0: number, x1: number, y0: number, ink: 'white' | 'blue' | 'green') =>
		glowing(
			s,
			ink,
			[x + x1, y + y0, z + DIAL.before],
			[x + x1, y + y0 + 0.0035, z + DIAL.before],
			[x + x0, y + y0 + 0.0035, z + DIAL.before],
			[x + x0, y + y0, z + DIAL.before]
		);
	line(-0.02, 0.014, 0.02, 'white');
	line(-0.02, 0.004, 0.012, 'blue');
	line(-0.02, 0.018, -0.01, 'white');
	line(-0.008, 0.008, -0.026, 'green');
}

/** The screen in the middle with its map: streets, and the way as a blue line. Drawn, not copied. */
function map(s: Shape, y: number, z: number): void {
	const at = (u: number, v: number): P3 => [0.118 - u * 0.236, y + v * 0.118, z];
	const face = (ink: Ink, a: P3, b: P3, c: P3, d: P3) => glowing(s, ink, a, b, c, d);
	face('night', at(0, 0), at(0, 1), at(1, 1), at(1, 0));
	const z1 = z - 0.0006;
	const way = (ink: Ink, w: number, list: [number, number][]) => {
		for (let i = 1; i < list.length; i++) {
			const [a, b] = [at(...list[i - 1]!), at(...list[i]!)];
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const [nx, ny] = [((b[1] - a[1]) / l) * w, (-(b[0] - a[0]) / l) * w];
			const zz = ink === 'blue' ? z1 - 0.0006 : z1;
			face(
				ink,
				[a[0] + nx, a[1] + ny, zz],
				[b[0] + nx, b[1] + ny, zz],
				[b[0] - nx, b[1] - ny, zz],
				[a[0] - nx, a[1] - ny, zz]
			);
		}
	};
	const streets: [number, number][][] = [
		[
			[0.02, 0.3],
			[0.4, 0.42],
			[0.98, 0.36]
		],
		[
			[0.1, 0.95],
			[0.3, 0.5],
			[0.34, 0.04]
		],
		[
			[0.62, 0.97],
			[0.55, 0.4],
			[0.7, 0.03]
		],
		[
			[0.02, 0.72],
			[0.58, 0.7],
			[0.97, 0.82]
		],
		[
			[0.8, 0.96],
			[0.86, 0.36],
			[0.93, 0.04]
		]
	];
	for (const street of streets) way('grey', 0.0011, street);
	way('blue', 0.0024, [
		[0.36, 0.05],
		[0.33, 0.41],
		[0.555, 0.4],
		[0.6, 0.78],
		[0.8, 0.79]
	]);
}

/** How a windscreen stands: its foot and its top, each up and ahead of the middle. */
type Screen = { foot: [number, number]; top: [number, number] };

export function screenOf(make: Make, big: boolean): { half: number; screen: Screen } {
	const [, up, ahead] = make.eye;
	const end = make.length / 2;
	return {
		half: make.width / 2 - (big ? 0.08 : 0.1),
		screen: big
			? { foot: [0.95, end - 0.07], top: [2.5, end - 0.16] }
			: { foot: [up - 0.2, ahead + 1.18], top: [up + 0.2, ahead + 0.36] }
	};
}

/** Where the outer mirrors hang: on a car just over the body's own, which has no glass in it. */
function mirrorOf(make: Make, kind: CarKind | 'bus'): P3 {
	const [, up, ahead] = make.eye;
	if (kind === 'bus') return [make.width / 2 + 0.16, up + 0.1, ahead + 0.95];
	const skin = new Skin(BODY[kind]);
	const behind = BODY[kind].windows[0] + 0.16;
	const [x, y] = skin.onSide(behind, FACE[kind].mirror);
	return [x + 0.13, y, make.length / 2 - behind];
}

/**
 * The frame round the driver. `make` gives the eye and the size; the pillars run along the screen
 * and the roof over the head. Everything faces inward.
 */
export function cockpitShape(make: Make, kind: CarKind | 'bus'): Shape {
	const s = new Shape();
	const big = kind === 'bus';
	const [, up, ahead] = make.eye;
	const { half, screen } = screenOf(make, big);
	const roof = up + (big ? 0.72 : 0.2);
	dash(s, half, up, ahead, screen, big);
	pillars(s, half, screen, roof, ahead, big);
	doors(s, half, up, ahead, screen, big);
	mirrors(s, mirrorOf(make, kind), make.eye, big);
	// The lining over the head, and the visors.
	s.of('grey').quad(
		[half - 0.08, roof, ahead - 1.6],
		[half - 0.08, roof - (big ? 0 : 0.005), screen.top[1]],
		[-half + 0.08, roof - (big ? 0 : 0.005), screen.top[1]],
		[-half + 0.08, roof, ahead - 1.6]
	);
	const edge = screen.top[1];
	for (const x of [half * 0.46, -half * 0.46]) visor(s, x, roof - 0.012, edge - 0.02, big);
	if (!big) {
		const at: P3 = [0, up + 0.142, ahead + 0.5];
		mirror(s, { at, eye: make.eye, half: [0.115, 0.031], square: 3, deep: 0.03, bend: 0 });
		// Its arm goes up from behind it to the edge of the roof.
		s.of('plastic').bar([0, up + 0.16, ahead + 0.525], [0, roof, ahead + 0.51], 0.008, 0.012, 6);
	}
	// The hood over the clocks, right in front of the driver.
	const clocks = clocksOf(make, big);
	const [x, y, z] = clocks;
	s.of('plastic').egg([x, y + 0.006, z], [0.185, 0.064, 0.12], 26, 10, 2.1);
	s.of('glass').quad(
		[x + 0.13, y - 0.045, z - 0.124],
		[x + 0.13, y + 0.04, z - 0.121],
		[x - 0.13, y + 0.04, z - 0.121],
		[x - 0.13, y - 0.045, z - 0.124]
	);
	dials(s, clocks);
	return s;
}

/** A sun visor, folded up against the lining: a soft flat pad on its rod. */
function visor(s: Shape, x: number, y: number, z: number, big: boolean): void {
	const [w, l] = big ? [0.3, 0.2] : [0.19, 0.15];
	s.of('grey').egg([x, y - 0.012, z - l / 2], [w, 0.011, l / 2], 28, 6, 3.4);
	s.of('plastic').bar([x - w, y - 0.012, z - 0.012], [x + w * 1.12, y - 0.012, z - 0.012], 0.005);
	s.box([x - 0.045, y - 0.0245, z - l + 0.03], [x + 0.045, y - 0.0225, z - l + 0.052]);
}

/** The dashboard: a soft roll across the whole width under the screen. */
function dash(s: Shape, half: number, up: number, ahead: number, screen: Screen, big: boolean) {
	const top = big ? up - 0.42 : up - 0.255;
	const near = ahead + (big ? 0.62 : 0.68);
	const cut: [number, number][] = [
		[screen.foot[0] - 0.02, screen.foot[1] + 0.02],
		[top + 0.012, screen.foot[1] - 0.12],
		[top + 0.01, near + 0.12],
		[top - 0.02, near + 0.03],
		[top - 0.09, near],
		[top - 0.24, near + 0.06],
		[top - 0.5, near + 0.12]
	];
	const across = [half, half * 0.5, 0, -half * 0.5, -half];
	s.of('box').grid(cut.map(([y, z]) => across.map((x): P3 => [x, y, z])));
	for (const x of [half - 0.11, -half + 0.11, ...(big ? [] : [-0.2])])
		vent(s, x, top - 0.055, near - 0.004);
	// A strip of trim, two vents and the screen in the middle.
	s.of('grey').quad(
		[half, top - 0.105, near - 0.002],
		[half, top - 0.088, near - 0.002],
		[-half, top - 0.088, near - 0.002],
		[-half, top - 0.105, near - 0.002]
	);
	if (big) return;
	s.of('glass').box([-0.13, top - 0.02, near - 0.012], [0.13, top + 0.112, near + 0.004]);
	map(s, top - 0.013, near - 0.0135);
}

/** Air comes out between four slats. */
function vent(s: Shape, x: number, y: number, z: number): void {
	s.of('glass').box([x - 0.052, y - 0.03, z], [x + 0.052, y + 0.03, z + 0.01]);
	s.of('grey');
	for (let i = 0; i < 4; i++)
		s.box([x - 0.05, y - 0.023 + i * 0.0145, z - 0.005], [x + 0.05, y - 0.0205 + i * 0.0145, z]);
	s.box([x - 0.0015, y - 0.026, z - 0.006], [x + 0.0015, y + 0.026, z - 0.001]);
}

function pillars(
	s: Shape,
	half: number,
	screen: Screen,
	roof: number,
	ahead: number,
	big: boolean
): void {
	const [y0, z0] = screen.foot;
	const [, z1] = screen.top;
	const lean = big ? 0 : 0.13;
	for (const x of [-1, 1]) {
		const stuff: Stuff = big ? 'plastic' : 'grey';
		s.of(stuff).bar(
			[x * half, y0 - 0.05, z0],
			[x * (half - lean), roof, z1],
			big ? 0.05 : 0.042,
			big ? 0.05 : 0.036,
			8
		);
		// The rail over the door, and the pillar behind the shoulder.
		s.bar([x * (half - lean), roof, z1], [x * (half - lean), roof, ahead - 1.6], 0.035, 0.035, 8);
		s.bar(
			[x * half, y0 - 0.1, ahead - (big ? 0.9 : 0.42)],
			[x * (half - lean), roof, ahead - (big ? 0.9 : 0.34)],
			0.05,
			0.045,
			8
		);
	}
	s.of('grey').bar([half - lean, roof, z1], [-half + lean, roof, z1], 0.03, 0.03, 8);
}

/** The doors up to their windows. */
function doors(s: Shape, half: number, up: number, ahead: number, screen: Screen, big: boolean) {
	const sill = big ? up - 0.75 : up - 0.24;
	for (const x of [-1, 1]) {
		const at = (y: number, z: number, d = 0): P3 => [x * (half - d), y, z];
		const wall = [
			[at(sill, screen.foot[1] - 0.05), at(sill, ahead - 1.6)],
			[at(sill - 0.015, screen.foot[1] - 0.05, 0.05), at(sill - 0.015, ahead - 1.6, 0.05)],
			[at(sill - 0.3, screen.foot[1] - 0.05, 0.07), at(sill - 0.3, ahead - 1.6, 0.07)],
			[at(sill - 0.8, screen.foot[1] - 0.05, 0.05), at(sill - 0.8, ahead - 1.6, 0.05)]
		];
		s.of('plastic').grid(x > 0 ? wall : wall.map((row) => row.slice().reverse()));
	}
}

function mirrors(s: Shape, [x, y, z]: P3, eye: Make['eye'], big: boolean): void {
	for (const side of [-1, 1]) {
		const size: P3 = big ? [0.12, 0.2, 0.06] : [0.118, 0.082, 0.072];
		s.of('plastic').egg([side * x, y, z], size, 16, 9, 1.7);
		const half = big ? ([0.108, 0.185] as const) : ([0.104, 0.07] as const);
		const at: P3 = [side * x, y, z - size[2] * 1.5];
		mirror(s, { at, eye, half, square: 2.6, deep: 0.1, bend: 0.075 });
	}
}
