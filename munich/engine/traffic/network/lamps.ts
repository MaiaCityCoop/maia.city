// The lamps at the junctions as people on foot and the masts themselves read them (people/signals.ts):
// whoever drives obeys the very same ones, so nobody gets green while somebody walks across.
import { type Signal, signalling } from '../../people/signals';
import { readSpots, readStreets } from '../../people/streets';
import type { Baked } from '../../parts';
import type { Pt } from '../../../city/geo';

/** Metres between the end of a lane and the lamp it obeys, and between a junction and its lamps. */
const REACH = 34;

/** What the lamps of one junction say: seconds against the clock, and which way has turn 0. */
export type Lamps = { shift: number; alone: boolean; main: Pt; mates: readonly Signal[] };

export const lampsOf = (baked: Baked): Generator<void, Signal[]> =>
	signalling(readStreets(baked), readSpots(baked));

/** The group of lamps most lanes that end at a junction look at, or none if there is none near. */
export function groupAt(ends: { p: Pt; dir: Pt }[], lamps: readonly Signal[]): Lamps | null {
	const votes = new Map<number, { n: number; near: number; one: Signal }>();
	for (const { p, dir } of ends) {
		let best: Signal | null = null;
		let near = REACH;
		for (const s of lamps) {
			// Its own lamp counts, or that of the way it crosses; the nearer one of its own first.
			const own = s.dx * dir[0] + s.dz * dir[1] > 0.6 ? 0 : 12;
			const far = Math.hypot(s.x - p[0], s.z - p[1]) + own;
			if (far < near) [best, near] = [s, far];
		}
		if (!best) continue;
		const was = votes.get(best.junction);
		if (!was) votes.set(best.junction, { n: 1, near, one: best });
		else {
			was.n++;
			if (near < was.near) [was.near, was.one] = [near, best];
		}
	}
	const [most] = [...votes.values()].sort((a, b) => b.n - a.n || a.near - b.near);
	if (!most) return null;
	const { one } = most;
	const mates = lamps.filter((s) => s.junction === one.junction);
	const first = mates.find((s) => s.turn === 0) ?? one;
	return { shift: one.shift, alone: one.alone, main: [first.dx, first.dz], mates };
}

/** Metres between the end of a lane and the lamp that hangs over it. */
const OWN = 14;

/** The lamp at the end of a lane that faces its drivers, or null where there is none. */
export function lampAt(lamps: readonly Signal[], [x, z]: Pt, [dx, dz]: Pt): Signal | null {
	let own: Signal | null = null;
	let near = OWN;
	for (const s of lamps) {
		const far = Math.hypot(s.x - x, s.z - z);
		if (far < near && s.dx * dx + s.dz * dz > 0.9) [own, near] = [s, far];
	}
	return own;
}
