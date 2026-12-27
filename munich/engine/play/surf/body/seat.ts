// Things that never bend: the beam people sit on beside the bridge, weathered timber on two short
// posts in the water, and a board nobody holds.
import { board, type Cut } from './board';
import { type Grown, Mesh, THING } from './grow';
import { PAINT } from './paint';
import { newBones, poseOf, solve, type V3 } from './skeleton';

/** The upper face is y 0, the length runs along z. */
export const SEAT = { long: 3.9, wide: 0.32, thick: 0.2, post: 2.4 } as const;
/** A row for things that never bend: only the bone of things counts. */
export const STILL = poseOf({
	at: [0, 0.95, 0],
	left: [-0.23, 0.9, 0],
	right: [0.23, 0.9, 0],
	footL: [-0.1, 0.085, 0],
	footR: [0.1, 0.085, 0],
	thing: [0, 0, 0, 0, 0, 0]
});

function box(m: Mesh, a: V3, b: V3): void {
	const p = (x: number, y: number, z: number): V3 => [
		x ? b[0] : a[0],
		y ? b[1] : a[1],
		z ? b[2] : a[2]
	];
	const faces: V3[][] = [
		[p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)],
		[p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
		[p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)],
		[p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)],
		[p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
		[p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0)]
	];
	for (const face of faces) m.sheet(face, THING, PAINT.wood, 2, 0);
}
/** A board by itself, its deck up, its nose to the north. */
export function growBoard(cut: Cut): Grown {
	const m = new Mesh(solve(STILL, newBones()), { at: () => 1 } as never);
	board(m, cut);
	return m.done();
}
export function growSeat(): Grown {
	const m = new Mesh(solve(STILL, newBones()), { at: () => 1 } as never);
	const [w, l] = [SEAT.wide / 2, SEAT.long / 2];
	box(m, [-w, -SEAT.thick, -l], [w, 0, l]);
	for (const z of [-l + 0.5, l - 0.5])
		box(m, [-0.11, -SEAT.post, z - 0.11], [0.11, -SEAT.thick, z + 0.11]);
	return m.done();
}
