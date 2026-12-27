// One oar. It lies along x: the handle inboard on the positive side, the blade outboard on the
// negative one, and the place where it rests in the rowlock at the origin.
import { Shape, smooth, type V3 } from './shape';

/** Metres from the rowlock to the end of the handle and to the tip of the blade. */
export const INBOARD = 0.68;
export const OUTBOARD = 1.72;
/** The middle of the blade, where the water pushes. */
export const PRESS = 1.45;
const BLADE = 0.56;

export function oar(fine: boolean): Shape {
	const s = new Shape();
	const sides = fine ? 10 : 5;
	const loom: V3[] = [];
	const thick: number[] = [];
	const put = (x: number, r: number) => {
		loom.push([x, 0, 0]);
		thick.push(r);
	};
	for (const [x, r] of [
		[INBOARD, 0.012],
		[INBOARD - 0.006, 0.0165],
		[INBOARD - 0.05, 0.018],
		[INBOARD - 0.115, 0.0165],
		[INBOARD - 0.135, 0.021],
		[INBOARD - 0.2, 0.0235],
		[0.14, 0.0245],
		[-0.16, 0.0235],
		[-0.7, 0.0205],
		[-(OUTBOARD - BLADE), 0.0165]
	] as const)
		put(x, r);
	s.of('oar').tube(loom, thick, sides);
	// A leather sleeve with a thick collar keeps it from slipping through the rowlock.
	s.of('leather').tube(
		[
			[0.12, 0, 0],
			[0.11, 0, 0],
			[-0.13, 0, 0],
			[-0.14, 0, 0]
		],
		[0.0245, 0.0275, 0.027, 0.0235],
		sides
	);
	if (fine)
		s.tube(
			[
				[0.125, 0, 0],
				[0.12, 0, 0],
				[0.095, 0, 0],
				[0.09, 0, 0]
			],
			[0.026, 0.039, 0.039, 0.026],
			sides
		);
	blade(s, fine);
	return s;
}

/** The blade widens from the loom, is a little hollow and has a rib down its back. */
function blade(s: Shape, fine: boolean): void {
	const n = fine ? 12 : 4;
	const across = fine ? [-1, -0.6, -0.2, 0, 0.2, 0.6, 1] : [-1, 0, 1];
	const rows = (face: number) =>
		across.map((k) =>
			Array.from({ length: n + 1 }, (_, i): V3 => {
				const t = i / n;
				const wide = 0.017 + 0.056 * smooth(0, 0.62, t) - 0.012 * smooth(0.9, 1, t) * Math.abs(k);
				const rib = 0.013 * (1 - smooth(0, 0.85, t)) * Math.exp(-((k / 0.3) ** 2));
				const hollow = -0.016 * t * (1 - k * k) * smooth(0, 0.5, t);
				return [
					-(OUTBOARD - BLADE) - BLADE * t,
					k * wide,
					hollow + face * (0.0045 * (1 - 0.55 * k * k) + rib)
				];
			})
		);
	const [front, back] = [rows(1), rows(-1)];
	s.of('oar').skin(
		front.map((row) => row.slice().reverse()),
		true
	);
	s.skin(back.map((row) => row.slice().reverse()));
	const edge = (k: number) => [front.at(k)!, back.at(k)!];
	s.skin(edge(-1), true).skin(edge(0));
	const tip = (rows: V3[][]) => rows.map((row) => row.at(-1)!);
	s.skin([tip(front), tip(back)]);
}
