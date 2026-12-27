// Eating and buying outdoors: cafe tables under parasols, the beer garden's benches, and the
// counters under striped awnings that make the Viktualienmarkt.
import { oval, Shape, type V3 } from './shape';
import { CODE, IRON, of, STEEL, type Stuff, WOOD } from './stuff';

const CANE: Stuff = { colour: 0xa8875a, gloss: 0.25 };
const CLOTH: Stuff = { colour: 0xffffff, code: CODE.tint, gloss: 0.08 };
const GOODS: Stuff = { colour: 0xffffff, code: CODE.goods, gloss: 0.3 };

/** A bistro table for two to four. */
export function table(fine: boolean): Shape {
	const s = of(new Shape(), IRON);
	const sides = fine ? 14 : 7;
	s.turned(
		[0, 0, 0],
		[
			[0.22, 0],
			[0.2, 0.02],
			[0.03, 0.05],
			[0.03, 0.7]
		],
		fine ? 8 : 4
	);
	of(s, { colour: 0xb9a98f, gloss: 0.5 });
	s.turned(
		[0, 0, 0],
		[
			[0.33, 0.7],
			[0.35, 0.715],
			[0.35, 0.73],
			[0, 0.735]
		],
		sides
	);
	if (!fine) return s;
	of(s, { colour: 0xe9e5da, gloss: 0.7 }).turned(
		[0.1, 0.735, 0.08],
		[
			[0.035, 0],
			[0.04, 0.07],
			[0.0, 0.07]
		],
		7
	);
	return s.turned(
		[-0.12, 0.735, -0.1],
		[
			[0.06, 0],
			[0.09, 0.012],
			[0, 0.014]
		],
		8
	);
}

/** Whoever sits on it looks to -z. */
export function chair(fine: boolean): Shape {
	const s = of(new Shape(), CANE);
	s.box([0, 0.45, 0], [0.42, 0.035, 0.42]);
	const back = Array.from({ length: fine ? 7 : 3 }, (_, i, all = fine ? 6 : 2): V3 => {
		const a = (i / all - 0.5) * 1.7;
		return [Math.sin(a) * 0.24, 0, 0.02 + Math.cos(a) * 0.22];
	});
	for (let i = 0; i + 1 < back.length; i++) {
		const [a, b] = [back[i]!, back[i + 1]!];
		const [low, high] = [0.56, 0.86];
		const q = (p: V3, y: number): V3 => [p[0], y, p[2]];
		s.quad(q(a, low), q(b, low), q(b, high), q(a, high));
		s.quad(q(b, low), q(a, low), q(a, high), q(b, high));
	}
	of(s, STEEL);
	for (const x of [-0.18, 0.18]) {
		s.tube(
			[
				[x, 0, -0.2],
				[x, 0.45, -0.17]
			],
			0.011,
			3,
			false
		);
		s.tube(
			[
				[x, 0, 0.24],
				[x, 0.45, 0.17],
				[x, 0.84, 0.22]
			],
			0.011,
			3,
			false
		);
	}
	return s;
}

/** Three metres across, a pole in a stone foot. */
export function parasol(fine: boolean): Shape {
	const s = of(new Shape(), STEEL);
	s.turned(
		[0, 0, 0],
		[
			[0.28, 0],
			[0.28, 0.07],
			[0.03, 0.09],
			[0.025, 2.75],
			[0, 2.78]
		],
		fine ? 8 : 5
	);
	const ring = (r: number, y: number) => ({ points: oval([0, y, 0], r, r, 8, 9, Math.PI / 8) });
	of(s, CLOTH).loft([ring(1.46, 2.02), ring(1.48, 2.2), ring(0.8, 2.48), ring(0, 2.74)]);
	return s.loft([ring(0, 2.72), ring(0.8, 2.46), ring(1.47, 2.18), ring(1.45, 2.02)]);
}

/** The beer garden's table with a bench on either long side, 2.2 m. */
export function beerset(fine: boolean): Shape {
	const s = of(new Shape(), { ...WOOD, colour: 0xa97a3f });
	s.box([0, 0.76, 0], [2.2, 0.035, 0.55]);
	for (const z of [-0.6, 0.6]) s.box([0, 0.45, z], [2.2, 0.035, 0.26]);
	of(s, { colour: 0x2c4a33, gloss: 0.4 });
	for (const x of [-0.75, 0.75]) {
		s.box([x, 0.38, 0], [0.04, 0.74, 0.42]);
		for (const z of [-0.6, 0.6]) s.box([x, 0.22, z], [0.04, 0.44, 0.2]);
	}
	if (!fine) return s;
	// Mugs of a litre, some with foam still on them.
	for (const [x, z] of [
		[-0.8, 0.12],
		[-0.3, -0.14],
		[0.25, 0.1],
		[0.75, -0.1]
	] as const) {
		of(s, { colour: 0xd08a1c, gloss: 0.8 }).turned(
			[x, 0.778, z],
			[
				[0.045, 0],
				[0.05, 0.15]
			],
			7
		);
		of(s, { colour: 0xf6efdf, gloss: 0.3 }).turned(
			[x, 0.778, z],
			[
				[0.05, 0.15],
				[0.048, 0.18],
				[0, 0.185]
			],
			7
		);
	}
	return s;
}

/** A stall's front, 2.4 m wide: an awning out from the wall behind (+z), a counter, crates. */
export function counter(fine: boolean): Shape {
	const s = of(new Shape(), { colour: 0xffffff, code: CODE.striped, gloss: 0.08 });
	const [back, front, drop] = [2.75, 2.2, 1.98];
	const strips = fine ? 8 : 2;
	for (let i = 0; i < strips; i++) {
		const [a, b] = [-1.2 + (2.4 / strips) * i, -1.2 + (2.4 / strips) * (i + 1)];
		s.quad([b, front, -1.3], [a, front, -1.3], [a, back, 0], [b, back, 0]);
		s.quad(
			[a, front - 0.01, -1.3],
			[b, front - 0.01, -1.3],
			[b, back - 0.01, 0],
			[a, back - 0.01, 0]
		);
		s.quad([b, drop, -1.31], [a, drop, -1.31], [a, front, -1.3], [b, front, -1.3]);
		s.quad([a, drop, -1.3], [b, drop, -1.3], [b, front, -1.29], [a, front, -1.29]);
	}
	of(s, { ...WOOD, colour: 0x4f6b4a }).box([0, 0.42, -0.42], [2.2, 0.84, 0.6]);
	const crates = fine ? 5 : 2;
	for (let row = 0; row < 2; row++)
		for (let i = 0; i < crates; i++) {
			const x = -1.1 + (2.2 / crates) * (i + 0.5);
			const [y, z] = [0.9 - row * 0.36, -0.42 - row * 0.52];
			of(s, WOOD).box([x, y, z], [2.2 / crates - 0.03, 0.14, 0.42]);
			of(s, GOODS).loft([
				{ points: oval([x, y + 0.06, z], 1.02 / crates, 0.19, 8, 5) },
				{ points: oval([x, y + 0.13, z], 0.8 / crates, 0.14, 8, 4) },
				{ points: oval([x, y + 0.15, z], 0, 0, 8) }
			]);
		}
	return of(s, WOOD).box([0, 0.25, -0.94], [2.2, 0.5, 0.4]);
}

/** A tub with a small tree or flowers, as put out in front of cafes. */
export function tub(fine: boolean): Shape {
	const s = of(new Shape(), { colour: 0x5a5148, gloss: 0.2 });
	const sides = fine ? 10 : 6;
	s.turned(
		[0, 0, 0],
		[
			[0.24, 0],
			[0.32, 0.46],
			[0.28, 0.47],
			[0, 0.44]
		],
		sides
	);
	of(s, { colour: 0x2f4a26, gloss: 0.2 });
	return s.turned(
		[0, 0.4, 0],
		[
			[0.1, 0],
			[0.34, 0.22],
			[0.4, 0.5],
			[0.24, 0.8],
			[0, 0.92]
		],
		sides
	);
}
