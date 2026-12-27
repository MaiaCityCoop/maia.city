// The seats of a carriage: one shell for each person, a cushion that dips where one sits, a back
// that leans a little and ends round at the height of a head, on a steel arm from the wall.
import { Form, type P3, type Stuff } from '../form';

type Bend = readonly [ahead: number, up: number, inX: number, inY: number];
/**
 * The seat from the side, from under its front edge round to the back's foot: metres ahead of the
 * back's plane and over the floor, and the way into the cloth, for the round edges.
 */
const SIDE: readonly Bend[] = [
	[0.4, 0.37, 0, 1],
	[0.45, 0.385, -0.7, 0.7],
	[0.465, 0.42, -1, 0],
	[0.44, 0.455, -0.6, -0.8],
	[0.3, 0.45, 0, -1],
	[0.12, 0.432, 0, -1],
	[0.045, 0.45, -0.7, -0.7],
	[0.03, 0.56, -1, 0],
	[0.0, 0.85, -1, 0],
	[-0.03, 1.08, -1, 0],
	[-0.045, 1.13, -0.7, -0.7],
	[-0.075, 1.145, 0, -1],
	[-0.105, 1.12, 0.8, -0.6],
	[-0.095, 0.85, 1, 0],
	[-0.06, 0.38, 1, 0],
	[0.05, 0.37, 0, 1]
];
/** Round edges: how far in from the side, and how deep into the cloth. */
const EDGE: readonly (readonly [number, number])[] = [
	[0, 0.022],
	[0.022, 0]
];

/** Whoever sits on it looks along +z; its foot stands at y 0, its back's plane at z 0. */
export function seat(wide: number, cloth: Stuff, steel: Stuff): Form {
	const out = new Form().of(cloth);
	const xs = [...EDGE, ...EDGE.map(([x, deep]) => [wide - x, deep] as const).reverse()];
	const rows = SIDE.map(([ahead, up, ix, iy]) =>
		xs.map(([x, deep]): P3 => [x, up + iy * deep, ahead + ix * deep])
	);
	out.grid([...rows, rows[0]!], true);
	// Its two flat sides.
	for (const end of [0, xs.length - 1]) {
		const ring = rows.map((row) => row[end]!);
		// Cushion and back, each from corner to corner.
		for (const [a, b] of [
			[0, 7],
			[7, 14]
		] as const) {
			for (let i = 0; i < 3; i++) {
				const [p, q, r, s] = [ring[a + i]!, ring[a + i + 1]!, ring[b - i - 1]!, ring[b - i]!];
				if (end) out.quad(p, s, r, q);
				else out.quad(p, q, r, s);
			}
		}
	}
	out.of(steel).box([0.05, 0.3, 0.03], [wide - 0.05, 0.372, 0.36]);
	return out;
}
