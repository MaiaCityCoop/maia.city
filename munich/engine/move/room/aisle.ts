// Where one can walk in a tram or a bus: between the seats there is only the aisle, by the doors
// all of the floor. It widens and narrows evenly, so nobody is pushed aside with a jerk.
import type { Cabin } from '../ride';

/** From the window seat to the one beside it, and half the width of a seat with its shell. */
const [BESIDE, HALF] = [0.45, 0.22];
/** Metres before and behind a seat in which its row is in the way, and over which that fades. */
const [ROW, FADES] = [0.42, 0.45];
/** The same for the screens between the wall and the poles beside a door. */
const [SCREEN, OPENS] = [0.1, 0.3];

const fading = (off: number, whole: number, over: number): number => {
	const t = Math.min(Math.max((whole + over - off) / over, 0), 1);
	return t * t * (3 - 2 * t);
};
export type Aisle = Pick<Cabin, 'floor' | 'seats' | 'poles'>;

/** Metres left of the middle between which the aisle lies at a place `ahead`: right end, left end. */
export function aisleAt(
	{ floor, seats, poles }: Aisle,
	ahead: number,
	out: [number, number]
): [number, number] {
	out[0] = -floor.half;
	out[1] = floor.half;
	for (const { at, sit, single } of seats) {
		const near = sit ? fading(Math.abs(at[2] - ahead), ROW, FADES) : 0;
		if (!near) continue;
		const inner = Math.abs(at[0]) - (single ? 0 : BESIDE) - HALF;
		const edge = floor.half + (inner - floor.half) * near;
		if (at[0] > 0) out[1] = Math.min(out[1], edge);
		else out[0] = Math.max(out[0], -edge);
	}
	for (const [x, , z] of poles ?? []) {
		const edge =
			floor.half + (Math.abs(x) - floor.half) * fading(Math.abs(z - ahead), SCREEN, OPENS);
		if (x > 0) out[1] = Math.min(out[1], edge);
		else out[0] = Math.max(out[0], -edge);
	}
	return out;
}

/** The same for a body that keeps `margin` from everything; where it is too narrow, the middle. */
export function wayAt(cabin: Aisle, ahead: number, margin: number): number[] {
	const [right, left] = aisleAt(cabin, ahead, ends);
	const middle = (right + left) / 2;
	return [Math.min(right + margin, middle), Math.max(left - margin, middle)];
}
const ends: [number, number] = [0, 0];
