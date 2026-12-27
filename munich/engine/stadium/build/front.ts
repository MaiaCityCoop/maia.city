// Things with a front: a frame to think in, boxes in that frame, and printed cards on it.
import type { Pt } from '../../../city/geo';
import { looks } from '../plan/frame';
import type { Form, V3 } from './form';
import { cardOf, shapeOf } from './print';

/** A frame of its own for whatever has a front: `a` to the right of who looks at it, `o` outwards. */
export function front(x: number, z: number, face: number) {
	const [fx, fz] = looks(face);
	return (a: number, y: number, o: number): V3 => [x + fx * o + fz * a, y, z + fz * o - fx * a];
}
export type Front = ReturnType<typeof front>;

/** A box in such a frame: from a0 to a1, y0 to y1, o0 to o1. */
export function crate(
	f: Form,
	p: Front,
	[a0, a1]: Pt,
	[y0, y1]: Pt,
	[o0, o1]: Pt,
	skip = 'b'
): void {
	const [q, r, s] = [p(a0, y0, o0), p(a1, y0, o0), p(a0, y0, o1)];
	f.block(q, [s[0] - q[0], 0, s[2] - q[2]], [r[0] - q[0], 0, r[2] - q[2]], y1 - y0, skip);
}
/** A printed card on a front. */
export function card(
	f: Form,
	p: Front,
	name: string,
	a: number,
	y: number,
	o: number,
	high: number,
	wide = high * shapeOf(name)
): void {
	const [l, r] = [a - wide / 2, a + wide / 2];
	f.quad(p(l, y, o), p(r, y, o), p(r, y + high, o), p(l, y + high, o), cardOf(name));
}
