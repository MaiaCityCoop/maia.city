// Where trams meet trams: which routes share a track and from where to where, where they cross, and
// the knots of points and crossings that one tram has to leave before another may enter.
import { pause } from '../../../render/queue';
import type { Sample } from '../near';
import type { Paths, Spot } from '../paths';

/** Bodies on tracks closer than this would touch; twin tracks lie a little further apart. */
const TOUCH = 2.45;
const STEP = 3;
/** A tram keeps this far from a crossing until it is clear. */
const CLEAR = 5;
/** Knots closer than a whole tram are one: nobody may stand between them with the tail in one. */
const TRAIN = 42;

/** A stretch two routes share, in metres of the first (t) and of the second (p). */
export type Meet = {
	route: number;
	other: number;
	t0: number;
	t1: number;
	p0: number;
	p1: number;
	/** Whether both run the same way on the same track; else they cross or meet head on. */
	same: boolean;
};
/** A knot as one route passes it. */
export type Knot = { id: number; from: number; to: number };

/** The place on the other route beside a place on the first, and the other way round. */
export const overTo = (m: Meet, t: number) =>
	m.p0 + ((t - m.t0) * (m.p1 - m.p0)) / Math.max(m.t1 - m.t0, 1);
export const backTo = (m: Meet, p: number) =>
	m.t0 + ((p - m.p0) * (m.t1 - m.t0)) / Math.max(m.p1 - m.p0, 1);

type Open = Meet & { dot: number; n: number; last: number; up: number };

function samplesOf(paths: Paths, path: number, route: number): Sample[] {
	const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	const n = Math.max(1, Math.ceil(paths.length[path]! / STEP));
	return Array.from({ length: n + 1 }, (_, i) => {
		const s = (i / n) * paths.length[path]!;
		paths.at(path, s, spot);
		return { path: route, s, ...spot };
	});
}

function settled(o: Open): Meet {
	const { route, other, dot, n } = o;
	const same = dot / n > 0.8 && o.up > 0.6 * n;
	const more = same ? 0 : CLEAR;
	return {
		...{ route, other, same },
		t0: o.t0 - more,
		t1: o.t1 + more,
		p0: Math.max(o.p0 - more, -more),
		p1: o.p1 + more
	};
}

/** Asks quickly which samples lie closer than TOUCH to a place. */
class Grid {
	private readonly cells = new Map<number, Sample[]>();
	private readonly found: Sample[] = [];
	private key = (x: number, z: number) =>
		(Math.floor(x / STEP) + 4096) * 8192 + Math.floor(z / STEP) + 4096;

	constructor(tracks: Sample[][]) {
		for (const s of tracks.flat()) {
			const cell = this.cells.get(this.key(s.x, s.z));
			if (cell) cell.push(s);
			else this.cells.set(this.key(s.x, s.z), [s]);
		}
	}

	around(x: number, z: number): Sample[] {
		this.found.length = 0;
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++) {
				const cell = this.cells.get(this.key(x + a * STEP, z + b * STEP));
				if (!cell) continue;
				for (const s of cell)
					if ((s.x - x) ** 2 + (s.z - z) ** 2 < TOUCH * TOUCH) this.found.push(s);
			}
		return this.found;
	}
}

/** All stretches where a tram on one route could touch one on another, or on its own further on. */
function* meetsOf(tracks: Sample[][]): Generator<void, Meet[]> {
	const near = yield* pause(new Grid(tracks));
	const out: Meet[] = [];
	for (const [r, track] of tracks.entries()) {
		const open: Open[] = [];
		for (const [i, t] of track.entries()) {
			if (i % 16 === 15) yield;
			const best = new Map<Open | number, { q: Sample; d: number }>();
			for (const q of near.around(t.x, t.z)) {
				if (q.path === r && Math.abs(q.s - t.s) < 60) continue;
				const o = open.find((k) => k.other === q.path && Math.abs(q.s - k.last) < 11);
				const key = o ?? q.path * 10000 + Math.round(q.s / 25);
				const d = (q.x - t.x) ** 2 + (q.z - t.z) ** 2;
				if (d < (best.get(key)?.d ?? Infinity)) best.set(key, { q, d });
			}
			for (const [key, { q }] of best) {
				const dot = q.dx * t.dx + q.dz * t.dz;
				if (typeof key === 'number') {
					const same = open.find((k) => k.other === q.path && Math.abs(q.s - k.last) < 11);
					if (same) continue;
					open.push({
						...{ route: r, other: q.path, t0: t.s, t1: t.s, p0: q.s, p1: q.s },
						...{ same: false, dot, n: 1, last: q.s, up: 1 }
					});
					continue;
				}
				key.up += q.s > key.last ? 1 : 0;
				key.last = q.s;
				key.t1 = t.s;
				key.p0 = Math.min(key.p0, q.s);
				key.p1 = Math.max(key.p1, q.s);
				key.dot += dot;
				key.n++;
			}
			for (let k = open.length - 1; k >= 0; k--)
				if (t.s - open[k]!.t1 > 8) out.push(settled(open.splice(k, 1)[0]!));
		}
		out.push(...open.map(settled));
	}
	return out;
}

type Mark = { route: number; from: number; to: number; x: number; z: number };
/** The places of a stretch that only one tram may use: a crossing, and where tracks part or join. */
function marksOf(m: Meet, tracks: Sample[][], ends: Float32Array): Mark[] {
	const place = (s: number) => {
		const track = tracks[m.route]!;
		const i = Math.round((s / track.at(-1)!.s) * (track.length - 1));
		return track[Math.min(Math.max(i, 0), track.length - 1)]!;
	};
	const mark = (from: number, to: number, at: number): Mark => {
		const { x, z } = place(at);
		return { route: m.route, from, to, x, z };
	};
	if (!m.same) return [mark(m.t0, m.t1, (m.t0 + m.t1) / 2)];
	const out: Mark[] = [];
	// Both come from elsewhere, or both go on elsewhere.
	if (m.t0 > 8 && m.p0 > 8) out.push(mark(m.t0 - CLEAR, m.t0 + 2, m.t0));
	const [a, b] = [ends[m.route]!, ends[m.other]!];
	if (m.t1 < a - 8 && m.p1 < b - 8) out.push(mark(m.t1 - 2, m.t1 + CLEAR, m.t1));
	return out;
}

/** Joins marks that lie at one place, or so close behind each other that a tram spans them. */
function knotsOf(marks: Mark[], routes: number): Knot[][] {
	const group = marks.map((_, i) => i);
	const root = (i: number): number => {
		while (group[i] !== i) i = group[i] = group[group[i]!]!;
		return i;
	};
	const cells = new Map<string, number[]>();
	marks.forEach((m, i) => {
		const [a, b] = [Math.floor(m.x / 14), Math.floor(m.z / 14)];
		for (let x = a - 1; x <= a + 1; x++)
			for (let z = b - 1; z <= b + 1; z++)
				for (const k of cells.get(`${x},${z}`) ?? [])
					if (Math.hypot(marks[k]!.x - m.x, marks[k]!.z - m.z) < 14) group[root(i)] = root(k);
		const key = `${a},${b}`;
		cells.set(key, [...(cells.get(key) ?? []), i]);
	});
	const byRoute = Array.from({ length: routes }, (_, r) =>
		marks
			.flatMap((m, i) => (m.route === r ? [i] : []))
			.sort((a, b) => marks[a]!.from - marks[b]!.from)
	);
	for (const list of byRoute) {
		let end = -Infinity;
		list.forEach((i, k) => {
			if (k && marks[i]!.from - end < TRAIN) group[root(i)] = root(list[k - 1]!);
			end = Math.max(end, marks[i]!.to);
		});
	}
	return byRoute.map((list) => {
		const out: Knot[] = [];
		for (const i of list) {
			const { from, to } = marks[i]!;
			const now = out.at(-1);
			if (now && from - now.to < TRAIN) now.to = Math.max(now.to, to);
			else out.push({ id: root(i), from, to });
		}
		return out;
	});
}

export class Rails {
	private constructor(
		readonly routes: number,
		/** Meets by route and other route: `routes * route + other`. */
		readonly pairs: Meet[][],
		/** The knots of each route in order. */
		readonly knots: Knot[][]
	) {}

	/** Finds them step by step: every tram route is asked against every other. */
	static *of(paths: Paths, first: number, routes: number): Generator<void, Rails> {
		const tracks: Sample[][] = [];
		for (let r = 0; r < routes; r++) tracks.push(yield* pause(samplesOf(paths, first + r, r)));
		const meets = yield* meetsOf(tracks);
		const pairs: Meet[][] = Array.from({ length: routes * routes }, () => []);
		for (const m of meets) pairs[m.route * routes + m.other]!.push(m);
		for (const list of pairs) list.sort((a, b) => a.t0 - b.t0);
		const ends = Float32Array.from(tracks, (t) => t.at(-1)!.s);
		const marks = yield* pause(meets.flatMap((m) => marksOf(m, tracks, ends)));
		return new Rails(routes, pairs, knotsOf(marks, routes));
	}

	between(route: number, other: number): Meet[] {
		return this.pairs[route * this.routes + other]!;
	}

	/** Whether two ways through a knot touch where the second tram still has to pass. */
	cross(r: number, q: number, a: Knot, b: Knot, tail: number): boolean {
		for (const m of this.between(r, q)) {
			if (m.t0 > a.to || m.t1 < a.from || m.p0 > b.to || m.p1 < b.from) continue;
			if (!m.same) {
				if (tail < m.p1) return true;
			} else if (m.t0 > a.from && m.p0 > b.from && tail < m.p0 + 1) return true;
		}
		return false;
	}
}

/** Leads a route down and up again where its rails run under the ground. */
export function dive(paths: Paths, path: number, dark: [number, number][]): void {
	const n = paths.samples[path]!;
	for (const [from, to] of dark)
		for (let k = 0; k < n; k++) {
			const s = (k / (n - 1)) * paths.length[path]!;
			const deep = Math.min((s - from) * 0.14, (to - s) * 0.14, 6);
			if (deep > 0) paths.y[paths.first[path]! + k]! -= deep;
		}
}
