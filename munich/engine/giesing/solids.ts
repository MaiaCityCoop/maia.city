// What a body or a ball runs into at the viaduct: its columns, the walls of its ramp and the
// tunnel's mouth.
import type { HeightAt } from '../../city/height';
import type { Ring } from '../../city/outlines';
import type { Block } from '../move/solids';
import { APART, at, COLUMNS, DEEP, HALF, LONG, level, MOUTH, RAMP, THICK } from './plan';

/** Metres one piece of the ramp's walls is long. */
const PIECE = 7;

/** The place between `a` and `b` along and `v` and `w` across, from the ground up to `high`. */
function block(land: HeightAt, a: number, b: number, v: number, w: number, high: number): Block {
	const ring: Ring = [at(a, v), at(b, v), at(b, w), at(a, w)];
	return { rings: [ring], low: Math.min(...ring.map(([x, z]) => land(x, z))) - 0.5, high };
}

export function viaductSolids(land: HeightAt): Block[] {
	const out: Block[] = [];
	const top = (s: number) => level(land, s);
	for (const s of COLUMNS)
		for (const v of [-APART, APART])
			out.push(block(land, s - THICK, s + THICK, v - THICK, v + THICK, top(s) - DEEP));
	for (let s = 0; s < RAMP; s += PIECE) {
		const to = Math.min(s + PIECE, RAMP);
		// Lower than a step the ramp is a street like any other.
		for (const side of [-1, 1])
			out.push(block(land, s, to, side * HALF, side * (HALF - 0.7), top(to) + 0.95));
		if (to === RAMP) out.push(block(land, to - 0.5, to, -HALF, HALF, top(to)));
	}
	const from = LONG - MOUTH.deep;
	out.push(block(land, from + 6, LONG, -HALF, HALF, top(LONG) + MOUTH.high + MOUTH.roof));
	return out;
}
