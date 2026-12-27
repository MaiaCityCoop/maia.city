// The way across a junction. Where two streets cross, one swings from lane to lane; where many meet
// round a green or on both sides of an island, that curve would lead over the pavement, so there one
// follows the streets that lie inside the junction.
import type { Pt } from '../../../city/geo';
import type { Edge, Graph } from './graph';
import { cut, dist, even, lengthOf, nearest, pointAt, reversed, turn } from './line';

/** What a lane tells of its way through a junction. */
export type Arm = { line: Pt[]; edge: number; from: number; to: number };
/** Metres of a curve that may lie beside every street before one looks for another way: the corners
 * of a junction are rounder than the streets that meet there. */
const LEAVE = 3;
/** Metres between two points of a way, and how round its corners get. */
const STEP = 1.5;
const ROUNDS = [6, 16, 30] as const;

/** The smallest circle on a way, in metres: no car can turn on less than about four. */
export function tightest(line: readonly Pt[]): number {
	const total = lengthOf(line);
	let least = 99;
	for (let s = 0; s + 2 < total; s++) {
		const by = Math.abs(turn(pointAt(line, s).dir, pointAt(line, s + 2).dir));
		least = Math.min(least, 2 / Math.max(by, 0.01));
	}
	return least;
}

/** How far the middle of a car lies right of the middle of a street, seen along the line. */
function sideOf(line: readonly Pt[], p: Pt): number {
	const { at, d } = nearest(line, p);
	const { p: q, dir } = pointAt(line, at);
	return (p[0] - q[0]) * -dir[1] + (p[1] - q[1]) * dir[0] > 0 ? d : -d;
}

export class Bends {
	/** The streets that touch each junction, and those that lie in it. */
	private readonly outer: Edge[][];
	private readonly inner: Edge[][];

	constructor(private readonly graph: Graph) {
		const { junctions, edges, inner, at } = graph;
		this.outer = junctions.map(() => []);
		this.inner = junctions.map(() => []);
		for (const e of edges) for (const n of [e.from, e.to]) this.outer[at.get(n)!.id]!.push(e);
		for (const e of inner) this.inner[at.get(e.from)!.id]!.push(e);
	}

	/** Metres of a line on which the middle of a car is not on any street of the junction. */
	beside(line: readonly Pt[], junction: number): number {
		const streets = [...this.outer[junction]!, ...this.inner[junction]!];
		const points = even(line, 1);
		let out = 0;
		for (const p of points)
			if (!streets.some((e) => nearest(e.line, p).d < Math.max(e.width / 2 - 0.4, 1))) out++;
		return out;
	}

	/** The way from one lane to another: the plain curve, or along the streets in the junction where
	 * that one would leave them. */
	across(a: Arm, b: Arm, plain: Pt[], unfit: (line: Pt[]) => boolean): Pt[] {
		const off = this.beside(plain, a.to);
		if (off <= LEAVE) return plain;
		const middle = this.streets(a, b);
		const bad = (line: Pt[]) =>
			this.beside(line, a.to) + (unfit(line) ? 99 : 0) + (tightest(line) < 4 ? 6 : 0);
		let [best, least] = [plain, bad(plain) - 2];
		const ways = middle ? ROUNDS.map((r) => rounded(this.moved(middle, a, b), r)) : [];
		// Half way between the curve and the streets a corner is often just round enough.
		for (const line of [...ways, ...ways.map((w) => between(plain, w))]) {
			const cost = bad(line);
			if (cost < least) [best, least] = [line, cost];
		}
		return best;
	}

	/** The line of the streets, moved over as far as the lanes at both its ends lie. */
	private moved(middle: Pt[], a: Arm, b: Arm): Pt[] {
		const [p, q] = [a.line.at(-1)!, b.line[0]!];
		const line = even(middle, STEP);
		const [from, to] = [sideOf(middle, p), sideOf(middle, q)];
		const n = line.length - 1;
		const over = line.map((c, i): Pt => {
			const [l, r] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, n)]!];
			const d = dist(l, r) || 1;
			const by = from + ((to - from) * i) / n;
			return [c[0] - ((r[1] - l[1]) / d) * by, c[1] + ((r[0] - l[0]) / d) * by];
		});
		return [p, ...over.slice(1, -1), q];
	}

	/** The middle of the streets from the end of one lane to the beginning of another. */
	private streets(a: Arm, b: Arm): Pt[] | null {
		const { at, edges } = this.graph;
		const [ea, eb] = [edges[a.edge]!, edges[b.edge]!];
		const [backA, backB] = [at.get(ea.to)!.id !== a.to, at.get(eb.from)!.id !== b.from];
		const [lineA, lineB] = [
			backA ? reversed(ea.line) : ea.line,
			backB ? reversed(eb.line) : eb.line
		];
		const way = this.inside(a.to, backA ? ea.from : ea.to, backB ? eb.to : eb.from);
		if (!way) return null;
		const rest = cut(lineA, nearest(lineA, a.line.at(-1)!).at, lengthOf(lineA));
		const begin = cut(lineB, 0, nearest(lineB, b.line[0]!).at);
		const line = [...rest, ...way, ...begin];
		const clean = line.filter((p, i) => !i || dist(p, line[i - 1]!) > 0.05);
		return clean.length > 1 && lengthOf(clean) > 2 ? clean : null;
	}

	/** The shortest way over the streets inside a junction, none of them the wrong way. */
	private inside(junction: number, from: string, to: string): Pt[] | null {
		const best = new Map<string, { far: number; line: Pt[] }>([[from, { far: 0, line: [] }]]);
		const open = new Set([from]);
		while (open.size) {
			const node = [...open].reduce((m, n) => (best.get(n)!.far < best.get(m)!.far ? n : m));
			if (node === to) return best.get(node)!.line;
			open.delete(node);
			const { far, line } = best.get(node)!;
			for (const e of this.inner[junction]!) {
				const ahead = e.from === node;
				if (!ahead && (e.to !== node || e.oneway)) continue;
				const next = ahead ? e.to : e.from;
				const long = far + lengthOf(e.line);
				if (long > 160 || (best.get(next)?.far ?? Infinity) <= long) continue;
				best.set(next, { far: long, line: [...line, ...(ahead ? e.line : reversed(e.line))] });
				open.add(next);
			}
		}
		return null;
	}
}

/** How far a line turns beyond the way it comes from and the way it goes, in radians: a curl. */
export function curls(line: readonly Pt[]): number {
	const all = lengthOf(line);
	let [now, low, high] = [0, 0, 0];
	let last = pointAt(line, 0).dir;
	for (let s = 1; s <= all; s++) {
		const { dir } = pointAt(line, s);
		now += Math.atan2(last[0] * dir[1] - last[1] * dir[0], last[0] * dir[0] + last[1] * dir[1]);
		[low, high, last] = [Math.min(low, now), Math.max(high, now), dir];
	}
	return Math.max(Math.min(now, 0) - low, high - Math.max(now, 0));
}

/** Takes the corners out of a line; both ends and the way they point stay. */
function rounded(line: readonly Pt[], rounds: number): Pt[] {
	let now = even(line, STEP);
	for (let r = 0; r < rounds; r++)
		now = now.map((p, i) => {
			if (i < 2 || i > now.length - 3) return p;
			const [a, b] = [now[i - 1]!, now[i + 1]!];
			return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
		});
	return even(now, 1);
}

/** The line half way between two that begin and end in the same places. */
function between(a: readonly Pt[], b: readonly Pt[]): Pt[] {
	const [la, lb] = [lengthOf(a), lengthOf(b)];
	const n = Math.max(Math.ceil(Math.max(la, lb)), 4);
	return Array.from({ length: n + 1 }, (_, i): Pt => {
		const [p, q] = [pointAt(a, (i / n) * la).p, pointAt(b, (i / n) * lb).p];
		return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
	});
}
