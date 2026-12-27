// What stands along a pavement: benches, bins, bollards, post boxes, hydrants, signs, columns.
import { oval, Shape, type V3 } from './shape';
import { CODE, GLASS, IRON, of, STEEL, type Stuff, WHITE, WOOD } from './stuff';

const YELLOW: Stuff = { colour: 0xf2b705, gloss: 0.55 };
const GREY: Stuff = { colour: 0x4a4e52, gloss: 0.4, metal: 0.4 };

/** Slatted oak on cast-iron feet; whoever sits on it looks to -z. */
export function bench(fine: boolean): Shape {
	const s = of(new Shape(), WOOD);
	const slats = fine ? 4 : 1;
	for (let i = 0; i < slats; i++) {
		const wide = 0.42 / slats;
		s.box([0, 0.44, -0.2 + wide * (i + 0.5)], [1.8, 0.035, wide * (fine ? 0.82 : 1)]);
	}
	for (let i = 0; i < (fine ? 3 : 1); i++) {
		const y = fine ? 0.58 + i * 0.125 : 0.7;
		s.box([0, y, 0.255 + (y - 0.5) * 0.22], [1.8, fine ? 0.1 : 0.34, 0.03]);
	}
	of(s, IRON);
	for (const x of [-0.72, 0.72]) {
		s.box([x, 0.21, -0.16], [0.05, 0.42, 0.05]);
		s.box([x, 0.21, 0.2], [0.05, 0.42, 0.05]);
		s.box([x, 0.41, 0.02], [0.05, 0.035, 0.44]);
		s.tube(
			[
				[x, 0.42, 0.21],
				[x, 0.9, 0.34]
			],
			0.022,
			4
		);
	}
	return s;
}

export function bin(fine: boolean): Shape {
	const s = of(new Shape(), GREY);
	const sides = fine ? 14 : 7;
	s.turned(
		[0, 0, 0],
		[
			[0.2, 0.04],
			[0.21, 0.08],
			[0.21, 0.8],
			[0.19, 0.82],
			[0.18, 0.78],
			[0, 0.76]
		],
		sides
	);
	of(s, IRON).turned(
		[0, 0, 0],
		[
			[0.215, 0.94],
			[0.22, 0.97],
			[0.12, 1.03],
			[0, 1.04]
		],
		sides
	);
	for (const a of [0.5, 2.6, 4.7])
		s.tube(
			[
				[Math.sin(a) * 0.19, 0.78, Math.cos(a) * 0.19],
				[Math.sin(a) * 0.19, 0.96, Math.cos(a) * 0.19]
			],
			0.012,
			3,
			false
		);
	return s;
}

export function bollard(fine: boolean): Shape {
	const s = of(new Shape(), { colour: 0x33373a, gloss: 0.5, metal: 0.5 });
	const sides = fine ? 10 : 5;
	s.turned(
		[0, 0, 0],
		[
			[0.055, 0],
			[0.055, 0.8],
			[0.065, 0.82],
			[0.065, 0.86],
			[0.04, 0.91],
			[0, 0.92]
		],
		sides
	);
	return of(s, WHITE).turned(
		[0, 0, 0],
		[
			[0.0565, 0.66],
			[0.0565, 0.74]
		],
		sides
	);
}

/** A red pillar hydrant with two outlets. */
export function hydrant(fine: boolean): Shape {
	const s = of(new Shape(), { colour: 0xa32222, gloss: 0.5 });
	const sides = fine ? 12 : 6;
	s.turned(
		[0, 0, 0],
		[
			[0.16, 0],
			[0.16, 0.06],
			[0.1, 0.1],
			[0.095, 0.8],
			[0.12, 0.84],
			[0.12, 0.92],
			[0.07, 1.02],
			[0, 1.05]
		],
		sides
	);
	of(s, STEEL);
	for (const x of [-1, 1])
		s.tube(
			[
				[x * 0.08, 0.66, 0],
				[x * 0.18, 0.64, 0]
			],
			[0.05, 0.055],
			fine ? 8 : 5
		);
	return s;
}

/** The oval lid of an underground hydrant. */
export function lid(): Shape {
	const s = of(new Shape(), { colour: 0x3b3c3d, gloss: 0.35, metal: 0.5 });
	return s.cap({ points: oval([0, 0.012, 0], 0.13, 0.19, 10, 2.6) }, true);
}

/** The post's yellow box on its post, slot and horn to -z. */
export function postbox(fine: boolean): Shape {
	const s = of(new Shape(), GREY).box([0, 0.35, 0], [0.12, 0.7, 0.12]);
	of(s, YELLOW).box([0, 1.02, 0], [0.5, 0.72, 0.36]);
	s.loft([
		{ points: oval([0, 1.38, 0], 0.25, 0.18, 12, 9) },
		{ points: oval([0, 1.43, 0], 0.22, 0.15, 12, 7) },
		{ points: oval([0, 1.45, 0], 0, 0, 12) }
	]);
	if (!fine) return s;
	of(s, IRON).box([0, 1.25, -0.181], [0.34, 0.035, 0.01]);
	of(s, WHITE).box([0, 0.98, -0.181], [0.2, 0.14, 0.008]);
	return of(s, IRON).tube(
		[
			[-0.07, 1.11, -0.184],
			[0.02, 1.14, -0.184],
			[0.08, 1.11, -0.184],
			[0.02, 1.09, -0.184]
		],
		0.008,
		3
	);
}

/** An information stele with a map behind glass. */
export function info(): Shape {
	const s = of(new Shape(), { colour: 0x2f3a45, gloss: 0.5, metal: 0.3 });
	s.box([0, 1.12, 0], [0.82, 2.24, 0.12]);
	of(s, { colour: 0x2458a8, gloss: 0.5, code: CODE.sign });
	s.box([0, 2.02, -0.005], [0.78, 0.3, 0.125]);
	of(s, { colour: 0xd9dccf, code: CODE.poster, gloss: 0.85 });
	return s.box([0, 1.25, -0.004], [0.68, 1.1, 0.126]);
}

/** A Litfass column: posters all round under a flat iron hat. */
export function column(fine: boolean): Shape {
	const s = of(new Shape(), { colour: 0x6f7068, gloss: 0.3 });
	const sides = fine ? 24 : 10;
	s.turned(
		[0, 0, 0],
		[
			[0.72, 0],
			[0.72, 0.42],
			[0.66, 0.48]
		],
		sides
	);
	of(s, { colour: 0xcfc8b8, code: CODE.poster, gloss: 0.3 });
	s.turned(
		[0, 0, 0],
		[
			[0.64, 0.48],
			[0.64, 3.1]
		],
		sides
	);
	of(s, { colour: 0x39443c, gloss: 0.4 });
	return s.turned(
		[0, 0, 0],
		[
			[0.65, 3.08],
			[0.8, 3.16],
			[0.8, 3.26],
			[0.5, 3.46],
			[0.16, 3.6],
			[0, 3.86]
		],
		sides
	);
}

/** Sign plates on a post: the U of the underground, the S of the suburban trains, the stop's H. */
function post(s: Shape, high: number): Shape {
	return of(s, STEEL).turned(
		[0, 0, 0],
		[
			[0.045, 0],
			[0.045, high],
			[0, high + 0.01]
		],
		7
	);
}
const stroke = (s: Shape, path: V3[], r: number) => {
	for (const z of [-0.055, 0.055])
		s.tube(
			path.map(([x, y]): V3 => [z < 0 ? -x : x, y, z]),
			r,
			4
		);
	return s;
};
const LIT_WHITE: Stuff = { colour: 0xf4f4f0, gloss: 0.4, code: CODE.sign };

export function signU(): Shape {
	const s = post(new Shape(), 3.2);
	of(s, { colour: 0x0b4ea2, gloss: 0.5, code: CODE.sign }).box([0, 3.55, 0], [0.75, 0.75, 0.1]);
	const path: V3[] = [
		[-0.17, 3.77, 0],
		[-0.17, 3.5, 0],
		[-0.12, 3.39, 0],
		[0, 3.34, 0],
		[0.12, 3.39, 0],
		[0.17, 3.5, 0],
		[0.17, 3.77, 0]
	];
	return stroke(of(s, LIT_WHITE), path, 0.045);
}

export function signS(): Shape {
	const s = post(new Shape(), 3.15);
	of(s, { colour: 0x0a8a3c, gloss: 0.5, code: CODE.sign });
	const disc = (z: number): V3[] =>
		Array.from({ length: 18 }, (_, i): V3 => {
			const a = (i / 18) * Math.PI * 2;
			return [Math.cos(a) * 0.4, 3.55 + Math.sin(a) * 0.4, z];
		});
	s.loft([{ points: disc(-0.05).reverse() }, { points: disc(0.05).reverse() }]);
	s.cap({ points: disc(0.05) }, true).cap({ points: disc(-0.05).reverse() }, true);
	const path: V3[] = [
		[0.15, 3.7, 0],
		[0.07, 3.77, 0],
		[-0.07, 3.77, 0],
		[-0.15, 3.69, 0],
		[-0.1, 3.59, 0],
		[0.1, 3.51, 0],
		[0.15, 3.41, 0],
		[0.07, 3.33, 0],
		[-0.07, 3.33, 0],
		[-0.15, 3.4, 0]
	];
	return stroke(of(s, LIT_WHITE), path, 0.04);
}

/** The stop's sign, with a board for the timetable. */
export function signH(): Shape {
	const s = post(new Shape(), 2.7);
	of(s, { colour: 0xf3c200, gloss: 0.5 });
	const disc = (z: number): V3[] =>
		Array.from({ length: 14 }, (_, i): V3 => {
			const a = (i / 14) * Math.PI * 2;
			return [Math.cos(a) * 0.25, 2.62 + Math.sin(a) * 0.25, z];
		});
	s.loft([{ points: disc(-0.02).reverse() }, { points: disc(0.02).reverse() }]);
	s.cap({ points: disc(0.02) }, true).cap({ points: disc(-0.02).reverse() }, true);
	of(s, { colour: 0x0d6b38, gloss: 0.5 });
	for (const x of [-0.075, 0.075]) s.box([x, 2.62, 0], [0.045, 0.27, 0.052]);
	s.box([0, 2.62, 0], [0.13, 0.045, 0.052]);
	of(s, { colour: 0x1c5aa6, gloss: 0.4 }).box([0, 2.26, 0], [0.5, 0.16, 0.03]);
	of(s, WHITE).box([0, 1.55, 0], [0.4, 0.6, 0.03]);
	return s;
}

/** A glass shelter four metres long, open to -z, with a bench and a lit advertisement at its end. */
export function shelter(fine: boolean): Shape {
	const s = of(new Shape(), { colour: 0x3a3f44, gloss: 0.5, metal: 0.6 });
	s.box([0, 2.45, 0.1], [4.2, 0.12, 1.5]);
	for (const x of [-1.95, 1.95]) {
		s.box([x, 1.2, 0.72], [0.07, 2.4, 0.07]);
		s.box([x, 1.2, -0.35], [0.07, 2.4, 0.07]);
	}
	of(s, GLASS);
	const panes = fine ? 3 : 1;
	for (let i = 0; i < panes; i++)
		s.box([-1.95 + (3.9 / panes) * (i + 0.5), 1.25, 0.72], [3.9 / panes - 0.06, 1.95, 0.015]);
	s.box([-1.95, 1.25, 0.2], [0.015, 1.95, 0.95]);
	of(s, { colour: 0xe6e2d6, code: CODE.sign, gloss: 0.8 }).box(
		[2.0, 1.3, 0.18],
		[0.12, 1.75, 1.18]
	);
	of(s, { colour: 0x1c5aa6, code: CODE.sign, gloss: 0.5 }).box(
		[0, 2.45, -0.655],
		[2.4, 0.16, 0.02]
	);
	of(s, WOOD).box([-0.4, 0.46, 0.5], [2.4, 0.05, 0.34]);
	of(s, IRON);
	for (const x of [-1.4, 0.6]) s.box([x, 0.22, 0.5], [0.05, 0.44, 0.28]);
	return s;
}
