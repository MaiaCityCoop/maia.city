// The ground of the junctions on the way of each bus: nobody drives onto it who has no room behind
// it, for a bus that stands across a junction shuts it for everybody, itself in the end.
import type { Contact } from '../../network/contacts';
import type { Ahead } from '../../network/lines/ahead';
import type { Plan } from '../../network/plan';
import { type Bars, KEEP } from '../bars';
import { LENGTH } from './room';

export type Box = { from: number; to: number };

/** Two junctions so close that no bus fits between them are one, up to this length. */
const LONG = 40;
/** Metres from which on a lane met head on is a narrow street, not a crossing. */
const NARROW = 14;

export function boxesOf(plan: Plan): Box[][] {
	return plan.byBus.map((list, n) => {
		const by = new Map<number, Box>();
		const all: Box[] = [];
		for (const c of list) {
			const junction = plan.net.links[c.path - plan.lanes]?.junction ?? -1;
			if (c.same || c.path < plan.lanes || c.path >= plan.rails || junction < 0) continue;
			const was = by.get(junction);
			// A line may come over the same junction twice.
			if (was && c.t0 < was.to + LENGTH) was.to = Math.max(was.to, c.t1);
			else {
				const box = { from: c.t0, to: c.t1 };
				by.set(junction, box);
				all.push(box);
			}
		}
		const out: Box[] = [];
		for (const box of all.sort((a, b) => a.from - b.from)) {
			const last = out.at(-1);
			if (last && box.from < last.to + LENGTH + 2 && box.to - last.from < LONG)
				last.to = Math.max(last.to, box.to);
			else out.push(box);
		}
		// It waits at the line for the light, if there is one just before.
		for (const box of out)
			for (const g of plan.busGates[n]!)
				if (g.at < box.from && g.at > box.from - 14) box.from = g.at;
		return out;
	});
}

/** The next junction whose ground begins in front of `s`. */
export function nextBox(list: Box[], s: number): Box | undefined {
	let [low, high] = [0, list.length];
	while (low < high) {
		const mid = (low + high) >> 1;
		if (list[mid]!.from < s - 0.3) low = mid + 1;
		else high = mid;
	}
	return list[low];
}

/** Whether a lane comes the other way where two cannot pass, from its beginning on. */
export function headOn(plan: Plan, { same, path, p0, t0, t1, ps }: Contact): boolean {
	// Only places further and further along the lane are kept, so against it there is one.
	return !same && path < plan.lanes && p0 < 3 && t1 - t0 > NARROW && ps.length < 3;
}

/** Lets nobody else turn into a narrow street a bus is in and comes out of: also where it has only
 * just put its nose in and stands for people who cross. A bus that waits for its turn before a
 * junction keeps the next such street behind it free as well. */
export function oncoming(plan: Plan, met: Ahead, s: number, waits: boolean, bars: Bars): void {
	for (let k = met.from(s - LENGTH); k < met.list.length; k++) {
		const c = met.list[k]!;
		if (c.t0 > (waits ? s + LONG : s)) return;
		if (c.t1 < s - LENGTH || !headOn(plan, c)) continue;
		bars.put(c.path, 0, KEEP);
		if (c.t0 > s) return;
	}
}
