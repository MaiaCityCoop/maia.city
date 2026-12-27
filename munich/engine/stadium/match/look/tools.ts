// What a hand holds here: the flag of an assistant, the groundsman's fork. Modelled where a hanging
// right hand is.
import { PAINT } from '../../../people/models/paint';
import { type Ring, Shape, type V3 } from '../../../people/models/shape';
import { B } from '../../../people/motion/bones';

const ring = (x: number, y: number, z: number, r: number, hold: Ring['hold']): Ring => ({
	points: Array.from({ length: 5 }, (_, i): V3 => {
		const a = (i / 5) * Math.PI * 2;
		return [x + r * Math.sin(a), y, z + r * Math.cos(a)];
	}),
	...(hold ? { hold } : {})
});

/** A stick through the fist and a square of yellow cloth that hangs in folds. */
export function flag(): Shape {
	const s = new Shape();
	const hold = [B.handR!, B.handR!, 0] as const;
	const [x, top, z] = [0.197, 0.86, -0.03];
	s.with(PAINT.black, hold).loft([
		ring(x, top - 0.6, z - 0.1, 0.007, hold),
		ring(x, top, z, 0.009, hold)
	]);
	s.with(PAINT.accent, hold);
	const rows = 7;
	const at = (i: number, k: number): V3 => {
		const [u, v] = [i / rows, k / 4];
		const wave = 0.022 * Math.sin(u * 9 + v * 4) * v;
		return [
			x + wave,
			top - 0.24 - 0.34 * u - 0.05 * v,
			z - 0.045 - 0.055 * u - 0.3 * v * (1 - 0.25 * u)
		];
	};
	for (let i = 0; i < rows; i++)
		for (let k = 0; k < 4; k++) {
			const [a, b, c, d] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
			for (const p of [a, b, c, a, c, d])
				s.corners.push({ p, n: [1, 0, 0], paint: PAINT.accent, hold, shade: 0.95 });
		}
	return s;
}

/** A yellow card between two fingers, small enough for a breast pocket. */
export function card(): Shape {
	const hold = [B.handR!, B.handR!, 0] as const;
	const s = new Shape().with(PAINT.accent, hold);
	const [x, y, z] = [0.197, 0.75, -0.02];
	return s.box([x, y, z], [0.075, 0.105, 0.002]);
}

/** Ash handle, four tines: he lifts what the studs have torn and treads it down again. */
export function fork(): Shape {
	const s = new Shape();
	const hold = [B.held!, B.held!, 0] as const;
	const [x, z] = [0.194, 0];
	const tube = (a: V3, r: number, b: V3, q: number) =>
		s.loft([ring(...a, r, hold), ring(...b, q, hold)]);
	s.with(PAINT.accent, hold);
	tube([x, 0.24, z], 0.014, [x, 1, z], 0.013);
	s.with(PAINT.steel, hold);
	for (const off of [-0.075, -0.025, 0.025, 0.075])
		tube([x + off, 0, z], 0.004, [x + off, 0.24, z], 0.007);
	tube([x, 0.225, z], 0.09, [x, 0.25, z], 0.09);
	return s;
}
