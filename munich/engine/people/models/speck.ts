// The same things from so far away that only their outline is left: thirty-two triangles at most,
// one chunk of the library each.
import { oval, Shape } from './shape';
import { CODE, GREEN_IRON, IRON, LAMP, of, STEEL, type Stuff, WOOD } from './stuff';

const pole = (s: Shape, stuff: Stuff, r: number, high: number) =>
	of(s, stuff).loft([
		{ points: oval([0, 0, 0], r, r, 3) },
		{ points: oval([0, high, 0], r * 0.7, r * 0.7, 3) }
	]);

export function mast(): Shape {
	const s = pole(new Shape(), STEEL, 0.1, 8.7).box([0, 8.86, -0.95], [0.16, 0.08, 1.9]);
	return of(s, LAMP).box([0, 8.8, -1.62], [0.22, 0.02, 0.62]);
}

export function candelabra(): Shape {
	const s = pole(new Shape(), GREEN_IRON, 0.12, 4.2);
	of(s, LAMP).box([0, 4.45, 0], [0.28, 0.5, 0.28]);
	return of(s, LAMP).box([0, 3.95, 0], [1.25, 0.36, 0.2]);
}

export function cluster(): Shape {
	const s = pole(new Shape(), IRON, 0.1, 4.9);
	return of(s, LAMP).box([0, 4.3, 0], [1.1, 0.16, 0.3]).box([0, 4.65, 0], [0.3, 0.16, 1.1]);
}

const CLOTH: Stuff = { colour: 0xffffff, code: CODE.tint, gloss: 0.08 };
export function parasol(): Shape {
	const ring = (r: number, y: number) => ({ points: oval([0, y, 0], r, r, 6, 9) });
	const s = pole(new Shape(), STEEL, 0.03, 2.7);
	return of(s, CLOTH).loft([ring(1.46, 2.05), ring(0, 2.74)]);
}

export function counter(): Shape {
	const s = of(new Shape(), { colour: 0xffffff, code: CODE.striped, gloss: 0.08 });
	s.quad([1.2, 1.98, -1.3], [-1.2, 1.98, -1.3], [-1.2, 2.2, -1.3], [1.2, 2.2, -1.3]);
	s.quad([1.2, 2.2, -1.3], [-1.2, 2.2, -1.3], [-1.2, 2.75, 0], [1.2, 2.75, 0]);
	of(s, { ...WOOD, colour: 0x4f6b4a }).box([0, 0.42, -0.6], [2.2, 0.84, 0.9]);
	return of(s, { colour: 0xffffff, code: CODE.goods, gloss: 0.3 }).box(
		[0, 0.92, -0.6],
		[2.1, 0.14, 0.8]
	);
}

export function beerset(): Shape {
	const s = of(new Shape(), { ...WOOD, colour: 0xa97a3f });
	s.box([0, 0.76, 0], [2.2, 0.05, 0.55]);
	return s;
}
