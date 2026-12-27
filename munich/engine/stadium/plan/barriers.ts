// The rails between standing people. The rule for places of assembly sets them: 1.1 m high, one row
// of them after every five steps, each 3 to 5.5 m long, not more than 5 m apart, and the gaps of one
// row covered by the rails of the next. Where exactly the real ones stand is not known.
import { at, run, sOf, stretch } from './edge';
import { aisleAt, dOf, holeAt, length, rowsAt, type Stand, yOf } from './rows';

export const BARRIER = { high: 1.1, long: 4, gap: 3, every: 5, pipe: 0.05, post: 1.3 } as const;

/** One rail: from `s` to `e` along the front line, on the lip of row `row`, `y` its floor. */
export type Barrier = {
	row: number;
	s: number;
	e: number;
	d: number;
	y: number;
	from: { x: number; z: number };
	to: { x: number; z: number };
};

const known = new Map<string, Barrier[]>();
export function barriers(stand: Stand): readonly Barrier[] {
	const old = known.get(stand.name);
	if (old) return old;
	const out: Barrier[] = [];
	known.set(stand.name, out);
	if (stand.kind !== 'standing') return out;
	const step = BARRIER.long + BARRIER.gap;
	for (let row = BARRIER.every, k = 0; row < stand.rows; row += BARRIER.every, k++) {
		const d = dOf(stand, row) - 0.05;
		const all = run(stand.edge, length(stand), d);
		for (let u = 0.4 - (k % 2 ? step / 2 : 0); u < all; u += step) {
			const cut = clear(stand, row, d, Math.max(u, 0.3), Math.min(u + BARRIER.long, all - 0.3));
			if (!cut) continue;
			const [s, e] = cut;
			const [p, q] = [at(stand.edge, s, d), at(stand.edge, e, d)];
			const [from, to] = [
				{ x: p.x, z: p.z },
				{ x: q.x, z: q.z }
			];
			out.push({ row, s, e, d, y: yOf(stand, row), from, to });
		}
	}
	return out;
}

/** The longest stretch between two spots of a row without stairs, mouths and fences, or null. */
function clear(
	stand: Stand,
	row: number,
	d: number,
	a: number,
	b: number
): [number, number] | null {
	let best: [number, number] | null = null;
	let start = -1;
	const width = (p: [number, number]) => (p[1] - p[0]) * stretch(stand.edge, p[0], d);
	for (let u = a; u <= b + 0.1; u += 0.1) {
		const s = sOf(stand.edge, u, d);
		const free =
			u <= b &&
			row < rowsAt(stand, s) &&
			aisleAt(stand, s, d, row, 0.1) < 0 &&
			!holeAt(stand, s, row) &&
			!stand.screens?.some((f) => Math.abs(f - s) < 0.2);
		if (free && start < 0) start = s;
		if (free || start < 0) continue;
		const now: [number, number] = [start, sOf(stand.edge, u - 0.1, d)];
		if (width(now) > (best ? width(best) : 1.4)) best = now;
		start = -1;
	}
	return best;
}
