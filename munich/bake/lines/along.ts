// Where on its way a line calls at each stop, in metres from the start of the way.
import type { Pt } from '../../city/geo';
import type { Call } from './feed';

/** A stop's sign stands at most this far from the middle of the lane or track. */
const REACH = 70;
/** Trams and buses open their doors on the right: a place that has the stop on its left hand counts
 * as this many metres farther away. */
const WRONG_SIDE = 9;
type Spot = { at: number; cost: number; before?: Spot };

/** The best place on every straight piece of the way that comes near the stop. */
function spots(way: Pt[], { x, z }: Call, doors: boolean): Spot[] {
	const out: Spot[] = [];
	let run = 0;
	for (let i = 1; i < way.length; i++) {
		const [a, b] = [way[i - 1]!, way[i]!];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(dx, dz);
		const t = long ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / long ** 2)) : 0;
		const d = Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z);
		const left = doors && (z - a[1]) * dx - (x - a[0]) * dz < -1.5 * long;
		if (d < REACH) out.push({ at: run + t * long, cost: (left ? d + WRONG_SIDE : d) ** 2 });
		run += long;
	}
	return out;
}

/**
 * One place for every stop, in order, as near as can be; -1 where the way does not reach. `doors`:
 * the stop has to lie on the right hand.
 */
export function alongs(way: Pt[], calls: Call[], doors: boolean): number[] {
	const out = calls.map(() => -1);
	const near = calls.map((c) => spots(way, c, doors));
	const from = near.findIndex((s) => s.length);
	if (from < 0) return out;
	const to = near.findLastIndex((s) => s.length);
	let last: Spot[] = near[from]!;
	const missed: number[] = [];
	for (let i = from + 1; i <= to; i++) {
		// A stop the way passes too far off is left out rather than bending the others.
		const next = near[i]!.flatMap(({ at, cost }): Spot[] => {
			const before = last.filter((s) => s.at <= at);
			if (!before.length) return [];
			const best = before.reduce((a, b) => (b.cost < a.cost ? b : a));
			return [{ at, cost: cost + best.cost, before: best }];
		});
		if (next.length) last = next;
		else missed.push(i);
	}
	let spot: Spot | undefined = last.reduce((a, b) => (b.cost < a.cost ? b : a));
	for (let i = to; i >= from; i--) {
		if (missed.includes(i)) continue;
		out[i] = spot!.at;
		spot = spot!.before;
	}
	return out;
}
