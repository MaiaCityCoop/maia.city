// The way on foot between two places in a yard: round trees, sheds and corners, on a grid of small
// squares. Whoever asks says where a body fits. For the gate, for films and for whoever is shown
// the way; nobody in the city's picture waits for it.
import type { Pt } from '../../../city/geo';

const CELL = 0.3;
/** Metres around both ends in which a way is looked for. */
const ROOM = 16;
const NEXT = [
	[1, 0, 1],
	[-1, 0, 1],
	[0, 1, 1],
	[0, -1, 1],
	[1, 1, 1.42],
	[1, -1, 1.42],
	[-1, 1, 1.42],
	[-1, -1, 1.42]
] as const;

/** From `a` to `b` in steps of about a third of a metre, both ends included; empty if there is no way. */
export function wayOver(free: (x: number, z: number) => boolean, a: Pt, b: Pt, room = ROOM): Pt[] {
	const [x0, z0] = [Math.min(a[0], b[0]) - room, Math.min(a[1], b[1]) - room];
	const wide = Math.ceil((Math.max(a[0], b[0]) + room - x0) / CELL);
	const high = Math.ceil((Math.max(a[1], b[1]) + room - z0) / CELL);
	const at = (p: Pt) => Math.round((p[1] - z0) / CELL) * wide + Math.round((p[0] - x0) / CELL);
	const place = (c: number): Pt => [x0 + (c % wide) * CELL, z0 + Math.floor(c / wide) * CELL];
	const [from, to] = [at(a), at(b)];
	const came = new Int32Array(wide * high).fill(-1);
	const known = new Int8Array(wide * high);
	const opens = (c: number) => {
		if (!known[c]) known[c] = c === from || c === to || free(...place(c)) ? 1 : -1;
		return known[c]! > 0;
	};
	// Squares by how far they are: a row of buckets, a third of a step each.
	const buckets: number[][] = [[from]];
	const cost = new Float64Array(wide * high).fill(Infinity);
	cost[from] = 0;
	came[from] = from;
	for (let k = 0; k < buckets.length && came[to]! < 0; k++)
		for (const c of buckets[k] ?? []) {
			if (Math.floor(cost[c]! * 3) !== k) continue;
			const [i, j] = [c % wide, Math.floor(c / wide)];
			for (const [di, dj, far] of NEXT) {
				if (i + di < 0 || j + dj < 0 || i + di >= wide || j + dj >= high) continue;
				const n = c + di + dj * wide;
				const all = cost[c]! + far;
				if (all >= cost[n]! || !opens(n)) continue;
				// Never cuts a corner between two squares that are shut.
				if (di && dj && !(opens(c + di) && opens(c + dj * wide))) continue;
				cost[n] = all;
				came[n] = c;
				(buckets[Math.floor(all * 3)] ??= []).push(n);
			}
		}
	if (came[to]! < 0) return [];
	const out: Pt[] = [b];
	for (let c = came[to]!; c !== from; c = came[c]!) out.push(place(c));
	return [...out, a].reverse();
}
