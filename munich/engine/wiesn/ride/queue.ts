// Who waits for a ride, and the lane before its entrance that stays free: a file of couples and
// families along the front, up to the first step, each a little closer than one stands elsewhere.
import { MAKERS, groundOf } from './all';
import { luck } from './pace';

/** Where a file begins, in the field's own metres, and the way it grows: along the street. */
export type Gate = { name: string; a: number; b: number; side: 1 | -1; front: number };
/** Read off the way that leads into each ride. The wheel is turned, and has its own yard. */
export const GATES: readonly Gate[] = MAKERS.map((make): Gate => {
	const { name, way } = make();
	const { a, b, half, turn } = groundOf(name);
	const [x, , z] = way[0]!;
	const [c, s] = [Math.cos(Math.PI / 2 - turn), Math.sin(Math.PI / 2 - turn)];
	const at = { a: a + x * c + z * s, b: b - x * s + z * c };
	// Away from the nearer end of the front, so that nobody waits before the neighbour.
	const side = at.b > b + 0.5 ? -1 : 1;
	return { name, ...at, side, front: a - half[0] };
});

/** Somebody who waits: where, and which way they look. `rank` 0 waits first in every crowd. */
export type Waiting = {
	a: number;
	b: number;
	da: number;
	db: number;
	rank: number;
	seed: number;
	/** Beside a grown-up, before the rides that children may go on. */
	child: boolean;
};
/** Too fast, too high or too rough for children. */
const GROWN = ['coaster', 'drop', 'disc'];
export function waiting(): Waiting[] {
	const out: Waiting[] = [];
	GATES.forEach(({ name, a, b, side, front }, n) => {
		if (name === 'wheel') return;
		// Beside the way in, then along the hoarding: two and two, with room between the pairs.
		const long = name === 'coaster' || name === 'mouse' ? 13 : name === 'disc' ? 5 : 9;
		for (let i = 0; i < long; i++)
			for (const k of [0, 1]) {
				const seed = n * 64 + i * 2 + k;
				if (k && luck(seed, 1) < 0.22) continue;
				const off = 1.35 + i * 0.86 + luck(seed, 2) * 0.24;
				const deep = Math.min(a, front - 0.7) - k * 0.62 - luck(seed, 3) * 0.12;
				const [da, db] = i ? [0.12, -side] : [1, -side * 0.4];
				const child = k === 1 && i > 0 && !GROWN.includes(name) && luck(seed, 4) < 0.34;
				out.push({ a: deep, b: b + side * off, da, db, rank: i / 16, seed, child });
			}
	});
	return out;
}
/** Whether a place lies in the lane before an entrance, or where people wait for it. */
export const queued = (a: number, b: number): boolean =>
	GATES.some(
		(g) =>
			a > g.front - 4.5 &&
			g.name !== 'wheel' &&
			(b - g.b) * g.side > -1.3 &&
			(b - g.b) * g.side < 12.5
	);
