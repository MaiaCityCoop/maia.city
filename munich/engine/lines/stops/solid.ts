// What of a stop one cannot walk through: the post, the mast of the board, and of the shelter its
// back and its lit case. Its bench is low and its front is open.
import type { Stand } from '..';
import { SHELTER } from './model';

export type Upright = { x: number; z: number; r: number; tall: number };

/** From a place beside a thing that looks along `heading` to metres east and south. */
export function turned(heading: number, x: number, z: number): readonly [number, number] {
	const [c, s] = [Math.cos(heading), Math.sin(heading)];
	return [x * c - z * s, x * s + z * c];
}

/** Closer to each other than anybody is wide, so a row of them is a wall. */
const GAP = 0.35;

export function uprights(stands: readonly Stand[]): Upright[] {
	return stands.flatMap(({ x, z, heading, left, shelter, board }) => {
		const out: Upright[] = [{ x, z, r: 0.06, tall: 2.8 }];
		if (board) out.push({ x: board[0], z: board[1], r: 0.08, tall: 3 });
		if (!shelter) return out;
		const [long, back] = [SHELTER.long / 2, SHELTER.deep / 2 - 0.06];
		const put = (across: number, along: number) => {
			const [dx, dz] = turned(heading + (left ? Math.PI : 0), across, along);
			out.push({ x: shelter[0] + dx, z: shelter[1] + dz, r: 0.05, tall: 2.5 });
		};
		for (let a = -long; a <= long; a += GAP) put(back, a);
		for (let b = -0.45; b < back; b += GAP) put(b, -long + 0.12);
		return out;
	});
}
