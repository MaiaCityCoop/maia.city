// Finds the tracks a line runs on: the timetable tells its way as a line of points that lie some
// metres beside the rails, the map knows every rail. Of all ways over the points of the network the
// one is taken that stays closest to the told one and is as long.
import type { Pt } from '../../../../city/geo';
import { cut, even, lengthOf, nearest, pointAt } from '../line';
import { lineOf, type Net, type On, type Piece } from './net';

/** Metres between two places that are compared, and how far beside the told way a rail may lie. */
const STEP = 24;
const BESIDE = 13;
/** Metres of detour that weigh as much as lying one metre beside. */
const DETOUR = 3;

type Mark = On & { d: number; cost: number; before: Mark | null; way: Piece[] | null };

function headings(line: Pt[]): Pt[] {
	return line.map((_, i) => {
		const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
		const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
	});
}

/** One more place along the told way: which rails are near, and how each is reached. */
function onward(net: Net, marks: Mark[], p: Pt, dir: Pt, gone: number): Mark[] {
	const near = net.around(p, dir, BESIDE).slice(0, 6);
	const out = near.map(
		(n): Mark => ({ piece: n.piece, at: n.at, d: n.d, cost: Infinity, before: null, way: null })
	);
	for (const m of marks) {
		const ways = net.reach(m, out, gone * 1.6 + 40);
		ways.forEach((way, i) => {
			if (!way) return;
			const q = out[i]!;
			const long =
				way.length === 1
					? q.at - m.at
					: way.slice(0, -1).reduce((n, w) => n + w.length, 0) - m.at + q.at;
			const cost = m.cost + q.d * q.d + Math.abs(long - gone) * DETOUR;
			if (cost < q.cost) Object.assign(q, { cost, before: m, way });
		});
	}
	return out.filter((q) => q.cost < Infinity);
}

/** The way over the tracks to the place with the least cost, back to its beginning. */
function wayTo(marks: Mark[]): Pt[] {
	let mark: Mark | null = marks.reduce((a, b) => (b.cost < a.cost ? b : a));
	const steps: Mark[] = [];
	for (; mark; mark = mark.before) steps.unshift(mark);
	const way: Piece[] = [steps[0]!.piece];
	for (const s of steps.slice(1)) way.push(...s.way!.slice(1));
	return lineOf(way, steps[0]!.at, steps.at(-1)!.at);
}

export type Matched = { line: Pt[]; dark: [number, number][] };
/**
 * The way over the tracks that belongs to a told way. Where the map has no rail, as in a tunnel, the
 * told way itself joins both ends; `dark` says from which metre to which.
 */
export function* match(net: Net, told: Pt[]): Generator<void, Matched> {
	const line = even(told, STEP);
	const dirs = headings(line);
	const gap = lengthOf(told) / Math.max(line.length - 1, 1);
	const out: Pt[] = [];
	const dark: [number, number][] = [];
	let marks: Mark[] = [];
	/** Metres of the told way since the last place with a rail beside it. */
	let since = 0;
	const add = () => {
		const more = marks.length ? wayTo(marks) : [];
		if (!more.length) return;
		if (out.length) {
			const from = nearest(told, out.at(-1)!).at;
			const to = nearest(told, more[0]!).at;
			const at = lengthOf(out);
			if (to > from + 8) out.push(...cut(told, from + 4, to - 4));
			dark.push([at, lengthOf([...out, more[0]!])]);
		}
		out.push(...more);
	};
	for (const [i, p] of line.entries()) {
		yield;
		since += gap;
		const next = marks.length ? onward(net, marks, p, dirs[i]!, since) : [];
		if (next.length) {
			marks = next;
			since = 0;
			continue;
		}
		const fresh = net.around(p, dirs[i]!, BESIDE);
		// One place without a rail may be a corner cut short; several, or a rail with no way to it,
		// are a hole in the map.
		if (marks.length && (!fresh.length || since < STEP * 1.5)) continue;
		add();
		since = 0;
		marks = fresh.map((n) => ({
			...{ piece: n.piece, at: n.at, d: n.d, cost: n.d * n.d },
			...{ before: null, way: null }
		}));
	}
	add();
	return { line: out, dark };
}

/** The shortest way over the tracks from the end of one line to the start of another. */
export function loop(net: Net, from: Pt[], to: Pt[], most: number): Pt[] {
	const end = pointAt(from, lengthOf(from));
	const start = { p: to[0]!, dir: pointAt(to, 0.5).dir };
	const [a] = net.around(end.p, end.dir, 3);
	const [b] = net.around(start.p, start.dir, 3);
	if (!a || !b) return [];
	const [way] = net.reach(a, [b], most);
	if (way) return lineOf(way, a.at, b.at);
	// Around a ring the way comes back to the piece it began on.
	for (const first of a.piece.next) {
		const [back] = net.reach({ piece: first, at: 0 }, [b], most);
		if (back) return lineOf([a.piece, ...back], a.at, b.at);
	}
	return [];
}
