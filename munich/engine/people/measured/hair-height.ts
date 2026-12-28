// How high hair stands over the scalp at every place of a head: as much as its cut says on top and at
// the sides, flat beside a parting, and close where it begins. Cards and closed skins share it.
import type { V3 } from '../models/shape';
import type { Cut } from './hair-cuts';
import type { Skull } from './hair-scalp';
import { mix, soft } from './hair-strip';

/** How far hair may stand off at a place: more on top, nothing at the edge it grows from. */
export function height(cut: Cut, p: V3, n: V3): number {
	const top = soft(0.3, 0.97, n[1]);
	const own =
		1 +
		0.16 * Math.sin(p[0] * 41 + p[2] * 57 + cut.high * 900) +
		0.1 * Math.sin(p[2] * 90 - p[1] * 71);
	// Long hair falls from the crown in one bow: full where the head turns down, it would be a box.
	const round = cut.to ? 1 - 0.42 * soft(0.15, 0.55, n[1]) * soft(0.98, 0.78, n[1]) : 1;
	return mix(cut.beside, cut.high, top) * own * round;
}

/** Metres of way on the scalp that the whole of its field stands for. */
export const FIELD = 0.12;

/** 0 to 1: how far hair may rise at a place; along a parting it lies flat. */
export function beside(cut: Cut, on: V3, n: V3): number {
	if (cut.part === undefined) return 1;
	const away = Math.hypot(on[0] - cut.part, Math.max(on[2] - 0.06, 0)) + (1 - soft(0.2, 0.7, n[1]));
	return cut.to ? mix(0.3, 1, soft(0.004, 0.045, away)) : soft(0, 0.035, away);
}

/** How much of the height of a cut the closed ground takes; the cards on it have the rest. */
export const groundShare = (cut: Cut, fills: number) =>
	mix(cut.to ? 0.62 : cut.rings ? 0.86 : 0.83, 0.95, fills);

/** Metres the closed ground stands off the scalp, so many metres inside the line where hair begins. */
export function groundAt(cut: Cut, on: V3, n: V3, inside: number, share: number): number {
	const part = beside(cut, on, n);
	const high = share * layered(cut, on) * height(cut, on, n) * part;
	return mix(0.0003, 0.0012, part) + high * soft(0.004, 0.045, inside);
}

/** Long hair from further down lies under what falls from above. */
export const layered = (cut: Cut, p: V3) => (cut.to ? mix(0.42, 1, soft(1.64, 1.765, p[1])) : 1);

/** Close above the forehead and the temples hair lies lower, and short hair at every edge. */
export function close(cut: Cut, skull: Skull, p: V3): number {
	if (cut.to ? p[2] > 0.03 || p[1] < 1.69 : p[1] < 1.56) return cut.to ? 1 : 0.25;
	const field = skull.above(p);
	return cut.to ? 0.45 + 0.55 * soft(0.5, 0.86, field) : 0.25 + 0.75 * soft(0.48, 0.72, field);
}
