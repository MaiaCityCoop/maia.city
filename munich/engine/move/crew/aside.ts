// The way through a car: where it runs between the seats, and the small step to the side that
// takes whoever walks there round those who stand.
import { DOES } from './poses';
import type { Fellow, Spot } from './who';

/** The middle of the way between the seats of both sides. */
export function middleOf(spots: readonly Spot[], half: number): number {
	const seats = spots.filter((p) => p.how === 'window' || p.how === 'beside');
	const left = Math.min(half, ...seats.filter((p) => p.left > 0).map((p) => p.left));
	const right = Math.max(-half, ...seats.filter((p) => p.left < 0).map((p) => p.left));
	return (left + right) / 2;
}

/** Between the middles of two bodies side by side, and how far ahead one makes way. */
const GAP = 0.54;
const SEES = 0.95;

/**
 * Moves somebody who walks to the side, past those who stand: across the way through the car, or
 * along the car for whoever heads for a door. `middle` is that of the way, `share` how much of
 * the step they take: none right before their own seat.
 */
export function aside(
	at: { x: number; z: number; heading: number },
	standing: readonly (Fellow | null)[],
	middle: number,
	half: number,
	share: number
): void {
	const most = half - 0.26;
	const { x, z } = at;
	const out = Math.min(Math.max((half - Math.abs(x)) / 0.4, 0), 1);
	const across = Math.sin(at.heading) ** 2;
	let [dx, dz] = [0, 0];
	for (const f of standing) {
		if (!f?.stands || f.does === DOES.dog) continue;
		const [a, b] = [Math.abs(x - f.left), Math.abs(z - f.ahead)];
		if (a > SEES || b > SEES) continue;
		// Always round them on the side where the way is.
		const side = middle < f.left ? -1 : 1;
		dx += side * Math.max(GAP - a, 0) * Math.min((1 - b / SEES) * 1.8, 1);
		dz += (z < f.ahead ? -1 : 1) * Math.max(GAP - b, 0) * Math.min((1 - a / SEES) * 1.8, 1);
	}
	if (Math.abs(x) < most) at.x = Math.min(Math.max(x + dx * (1 - across) * share, -most), most);
	at.z += Math.min(Math.max(dz, -0.3), 0.3) * across * out * share;
}
