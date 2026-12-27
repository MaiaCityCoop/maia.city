// The ground of the junctions on the way of each bus: nobody drives onto it who has no room behind
// it, for a bus that stands across a junction shuts it for everybody, itself in the end.
import type { Plan } from '../../network/plan';
import { LENGTH } from './room';

export type Box = { from: number; to: number };

/** Two junctions so close that no bus fits between them are one, up to this length. */
const LONG = 40;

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
