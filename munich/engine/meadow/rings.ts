// Where blades are drawn. Around the eye lie rings, each sqrt(2) wider than the one inside. Every
// ring is paved with squares that grow with its distance, and every square holds the same number
// of blades: a thousand on a hand's breadth at one's feet, a thousand on a room's floor far away.
// Blades get wider as they get fewer, never narrower than a pixel, so the grass stays as dense.
import type { Quality } from '../part';

export type Effort = {
	/** Blades on a square metre, times the square of its distance in metres. */
	blades: number;
	/** Metres from the eye at which the last blade has shrunk away. */
	reach: number;
	/** The same for flowers and leaves on the ground. */
	flowers: number;
	flowerReach: number;
};
export const EFFORT: Record<Quality, Effort> = {
	high: { blades: 30_000, reach: 64, flowers: 9_000, flowerReach: 40 },
	medium: { blades: 17_000, reach: 45, flowers: 5_000, flowerReach: 28 },
	low: { blades: 7_500, reach: 23, flowers: 2_000, flowerReach: 15 }
};

/** Metres within which blades no longer crowd, and the step from ring to ring. */
export const NEAREST = 2;
const STEP = Math.SQRT2;
/** Squares are this part of their distance wide. */
const PART = 7;
/** Rings hand over to each other in the first sixth of their width. */
export const OVERLAP = 1.07;
/** A ring's far squares need fewer blades than its near ones: from this many times its inner edge
 * on they are drawn from a smaller lot. */
export const FARTHER = 1.19;

export type Ring = {
	from: number;
	to: number;
	/** Side of its squares in metres. */
	side: number;
	/** 1 at the feet, less where the ground's own picture takes over. */
	share: number;
};

/** How much of the full number stands at a distance: from the middle on it is the ground's turn. */
export function thinned(d: number, reach: number): number {
	const t = Math.min(Math.max((d - reach * 0.22) / (reach * 0.78), 0), 1);
	return (1 - t) ** 1.5;
}

/** Blades on a square metre at a distance from the eye. */
export const density = (d: number, blades: number, reach: number): number =>
	(blades / Math.max(d, NEAREST) ** 2) * thinned(d, reach);

export function rings(reach: number): Ring[] {
	const out: Ring[] = [];
	let from = 0;
	let to = NEAREST;
	while (from < reach - 0.01) {
		const side = Math.max(from, NEAREST / STEP) / PART;
		out.push({ from, to: Math.min(to, reach), side, share: thinned(from, reach) });
		from = to;
		to *= STEP;
	}
	return out;
}

/** Blades in one square of a ring that lies `from` metres off or farther: what its nearest corner
 * may need. Nearer than the ring's own edge the ring inside takes over. */
export const perSquare = (ring: Ring, blades: number, reach: number, from = ring.from): number =>
	Math.ceil(density(Math.max(from, NEAREST), blades, reach) * ring.side ** 2);

/** Which part of the blades at a distance a ring draws; two neighbours always add up to 1. */
export function part(ring: Ring, d: number): number {
	const ramp = (edge: number) =>
		edge <= 0 ? 1 : Math.min(Math.max((d * OVERLAP - edge) / (edge * (OVERLAP - 1)), 0), 1);
	return ramp(ring.from) * (1 - (ring.to > ring.from ? rampAt(ring.to, d) : 0));
}
const rampAt = (edge: number, d: number) =>
	Math.min(Math.max((d * OVERLAP - edge) / (edge * (OVERLAP - 1)), 0), 1);
