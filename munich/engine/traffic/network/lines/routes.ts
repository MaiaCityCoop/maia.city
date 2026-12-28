// From the lines of the timetable to what trams drive on: every way laid on the mapped tracks, with
// its stops, the loop where it turns, and the edge of the world where it leaves.
import { type Pt, WORLD } from '../../../../city/geo';
import type { Way } from '../../../lines';
import { cut, dist, even, lengthOf, nearest, pointAt, smooth } from '../line';
import type { Street } from '../streets';
import { loop, match } from './match';
import { Net } from './net';

/** A tram stands with its nose this far past the sign of the stop, so its first door is there. */
export const PAST = 7.3;
/** Metres beyond the edge of the world where trams come in and go: a whole tram fits there. */
const OUT = 45;
/**
 * Metres of the way in that the way out begins with: three trams may stand there one behind the
 * other, and each can change from one way to the other where it stands.
 */
export const TAKEN = 150;
/** The longest way round from the last stop to the first one: in sight, and outside the world. */
const ROUND = 1600;
const AWAY = 6500;
/** Metres between the last and the first stop of one terminus. */
const APART = 320;

/** Metres from the depot, or to it, from which on it is worth another sign. */
const FAR = 400;
/** What stands on a tram without passengers. */
const EMPTY = 'Betriebsfahrt';

/** One way over the tracks. Lines may share one. */
export type Route = {
	line: Pt[];
	/** Where no rail is mapped, as in a tunnel: from which metre to which. */
	dark: [number, number][];
};
export type Halt = { name: string; at: number };
/** One line in one direction. */
export type Run = {
	number: string;
	to: string;
	route: number;
	/** Its stops, in metres of the route, and seconds by the timetable from the first to each. */
	halts: Halt[];
	after: number[];
	/** Departures from the first stop, in minutes of the day. */
	starts: number[];
	/** What a tram can go on as at the end of this run, where it stands. Empty: it leaves the world. */
	next: number[];
	/** Whether it begins where another run ends. */
	begins: boolean;
	/** Where on its route it waits until it is due, in metres: at its terminus. */
	wait: number;
	/** The same way without passengers, to or from the depot, for a tram the timetable does not
	 * name; -1 where none is needed. */
	empty: number;
	/** Which of the signs it carries, and between which metres: from and to the depot another. */
	sign: number;
	serves: [from: number, to: number];
};
export type Sign = { line: string; to: string };

const within = ([x, z]: Pt, more: number) =>
	x > WORLD.minX - more && x < WORLD.maxX + more && z > WORLD.minZ - more && z < WORLD.maxZ + more;

/** The part of a line between the first and the last time it is inside, cut at the edge itself. */
function kept(line: Pt[], more: number): Pt[] {
	const first = line.findIndex((p) => within(p, more));
	const last = line.findLastIndex((p) => within(p, more));
	if (first < 0) return [];
	const edge = (inner: Pt, outer: Pt): Pt => {
		let [a, b] = [inner, outer];
		for (let k = 0; k < 24; k++) {
			const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
			if (within(mid, more)) a = mid;
			else b = mid;
		}
		return a;
	};
	const out = line.slice(first, last + 1);
	if (first) out.unshift(edge(out[0]!, line[first - 1]!));
	if (last < line.length - 1) out.push(edge(out.at(-1)!, line[last + 1]!));
	return out;
}

/** A way on its tracks. `from` and `to`: the metres of the told way in the whole line. */
type Laid = {
	way: Way;
	line: Pt[];
	dark: [Pt, Pt][];
	/** Whether its first and its last stop lie inside the world. */
	first: boolean;
	last: boolean;
};

type Known = Map<unknown, Pick<Laid, 'line' | 'dark'>>;
function* lay(net: Net, way: Way, known: Known): Generator<void, Laid> {
	let on = known.get(way.way);
	if (!on) {
		const { line, dark } = yield* match(net, kept(way.way, OUT + 40));
		const at = (s: number) => pointAt(line, s).p;
		on = { line: kept(line, OUT), dark: dark.map(([a, b]) => [at(a), at(b)]) };
		known.set(way.way, on);
	}
	const near = ({ x, z }: { x: number; z: number }) => within([x, z], OUT);
	return { way, ...on, first: near(way.halts[0]!), last: near(way.halts.at(-1)!) };
}

const inWorld = (h: Way['halts'][number]) => h.along >= 0 && within([h.x, h.z], OUT);

/** The stops of a way on its tracks, in order; the way itself begins `from` metres on. */
function haltsOn(line: Pt[], way: Way, from: number): Halt[] {
	const list = way.halts.filter(inWorld);
	const long = lengthOf(line);
	let last = from;
	let along = list[0]?.along ?? 0;
	return list.map((h, i) => {
		// A way may pass one place twice: only what lies about as far on is asked.
		const gone = h.along - along;
		const a = Math.min(Math.max(i ? last + gone * 0.85 - 25 : from - 20, 0), long - 1);
		const b = Math.min(i ? last + gone * 1.15 + 45 : from + 1500, long);
		last = a + nearest(cut(line, a, Math.max(b, a + 1)), [h.x, h.z]).at;
		along = h.along;
		return { name: h.name, at: last };
	});
}

/** Rounds the corners of the map as a wheel does. */
const rounded = (line: Pt[]) => smooth(even(line, 2), 2, 2);

/** What a way becomes once its ends are settled. */
type Made = { line: Pt[]; from: number; begins: boolean; ends: boolean };

type Pair = { a: number; b: number; round: Pt[]; long: number };
/** Every way in that can go on as a way out of the same line, the shortest loops first. */
function* pairsOf(net: Net, laid: Laid[]): Generator<void, Pair[]> {
	const out: Pair[] = [];
	for (const [a, x] of laid.entries())
		for (const [b, y] of laid.entries()) {
			if (!x.last || !y.first || x.way.line !== y.way.line) continue;
			const [p, q] = [x.way.halts.at(-1)!, y.way.halts[0]!];
			if (dist([p.x, p.z], [q.x, q.z]) > APART) continue;
			yield;
			const round = loop(net, x.line, y.line, AWAY);
			const long = lengthOf(round);
			if (!round.length || (long > ROUND && round.every((r) => within(r, OUT)))) continue;
			out.push({ a, b, round, long });
		}
	return out.sort((p, q) => p.long - q.long);
}

/** Joins a way in to a way out over their loop, or cuts both where the loop leaves the world. */
function join(x: Laid, y: Laid, round: Pt[]): { in: Made; out: Made } {
	const away = round.findIndex((p) => !within(p, OUT));
	if (away >= 0) {
		const line = (l: Pt[]) => rounded(kept(l, OUT));
		const back = kept(round.slice(round.findLastIndex((p) => !within(p, OUT))), OUT);
		const more = { begins: false, ends: false };
		return {
			in: { line: line([...x.line, ...round.slice(1, away + 1)]), from: 0, ...more },
			out: { line: line([...back, ...y.line.slice(1)]), from: lengthOf(back), ...more }
		};
	}
	const whole = rounded([...x.line, ...round.slice(1), ...y.line.slice(1)]);
	const long = lengthOf(whole);
	const [end] = [nearest(cut(whole, 0, lengthOf(x.line) + 6), x.line.at(-1)!).at];
	const begin = Math.max(long - lengthOf(y.line), end);
	const stand = end + PAST + 1;
	return {
		in: { line: cut(whole, 0, stand), from: 0, begins: false, ends: true },
		out: {
			line: cut(whole, stand - TAKEN, long),
			from: begin - stand + TAKEN,
			begins: true,
			ends: false
		}
	};
}

/** Short runs that begin or end in the middle of the city come from its edge and go there without
 * stopping, on the way of their own line. */
function toEdge(l: Laid, laid: Laid[], side: 'first' | 'last'): Pt[] {
	const end = side === 'last' ? l.line.at(-1)! : l.line[0]!;
	const long = lengthOf(l.line);
	const { dir } = pointAt(l.line, side === 'last' ? long - 0.5 : 0.5);
	const found = laid
		.filter((o) => !o[side])
		.map((o) => ({ o, ...nearest(o.line, end) }))
		.filter(({ o, d, at }) => {
			const on = pointAt(o.line, at).dir;
			return d < 1.5 && on[0] * dir[0] + on[1] * dir[1] > 0.7;
		})
		.sort((a, b) => {
			const own = (o: Laid) => (o.way.line === l.way.line ? 0 : 1);
			return own(a.o) - own(b.o) || b.o.way.starts.length - a.o.way.starts.length;
		})[0];
	if (!found) return [];
	const { o, at } = found;
	return side === 'last' ? cut(o.line, at, lengthOf(o.line)) : cut(o.line, 0, at);
}

function* settled(net: Net, laid: Laid[]): Generator<void, Made[]> {
	const ins = new Map<number, Made>();
	const outs = new Map<number, Made>();
	for (const { a, b, round } of yield* pairsOf(net, laid)) {
		if (ins.has(a) && outs.has(b)) continue;
		yield;
		const both = join(laid[a]!, laid[b]!, round);
		if (!ins.has(a)) ins.set(a, both.in);
		if (!outs.has(b)) outs.set(b, both.out);
	}
	const all: Made[] = [];
	for (const [i, l] of laid.entries()) {
		const made = ins.get(i) ?? outs.get(i);
		if (made) {
			all.push(made);
			continue;
		}
		yield;
		const before = l.first ? toEdge(l, laid, 'first') : [];
		const after = l.last ? toEdge(l, laid, 'last') : [];
		const line = rounded([...before.slice(0, -1), ...l.line, ...after.slice(1)]);
		all.push({ line, from: lengthOf(before), begins: false, ends: false });
	}
	// Where only a line passes that ends in the city too, one goes where the empty ones of that go.
	const gone = laid.map((l, i) => ({ ...l, line: all[i]!.line, last: all[i]!.ends }));
	for (const [i, l] of laid.entries()) {
		const made = all[i]!;
		const open = l.last && !made.ends && within(made.line.at(-1)!, OUT - 2);
		if (!open) continue;
		yield;
		const others = gone.filter((o) => !within(o.line.at(-1)!, OUT - 2));
		const after = toEdge({ ...l, line: made.line }, others, 'last');
		if (after.length) made.line = rounded([...made.line, ...after.slice(1)]);
	}
	return all;
}

/** Whether two ways are one, to the width of a hand at their ends. */
function alike(a: Pt[], b: Pt[]): boolean {
	const [n, m] = [lengthOf(a), lengthOf(b)];
	if (Math.abs(n - m) > 4 || dist(a[0]!, b[0]!) > 0.5) return false;
	return [0, 1, 0.13, 0.31, 0.5, 0.72, 0.9].every(
		(t) => dist(pointAt(a, t * n).p, pointAt(b, t * m).p) < (t % 1 ? 1.5 : 0.5)
	);
}

/** Every tram line of the timetable on its tracks, step by step. */
export function* layRoutes(
	streets: Street[],
	ways: Way[]
): Generator<void, { routes: Route[]; runs: Run[]; signs: Sign[] }> {
	const net = yield* Net.of(streets);
	const known: Known = new Map();
	const laid: Laid[] = [];
	for (const w of ways) {
		if (w.kind !== 'tram' || !w.halts.some((h) => h.inside) || w.way.length < 2) continue;
		const one = yield* lay(net, w, known);
		if (one.line.length > 1) laid.push(one);
	}
	const made = yield* settled(net, laid);
	const { routes, runs } = yield* running(laid, made);
	follow(routes, runs, made);
	yield;
	const first = (r: Run) => runs.filter((o) => o.route === r.route).map((o) => o.halts[0]!.at);
	for (const r of runs) r.wait = r.begins ? Math.min(...first(r)) : r.halts[0]!.at;
	runs.forEach((r, i) => {
		const [from, to] = [r.halts[0]!.at, r.halts.at(-1)!.at];
		const long = lengthOf(routes[r.route]!.line);
		if (laid[i]!.first && !r.begins && from > FAR) r.serves[0] = from - 60;
		if (laid[i]!.last && !r.next.length && long - to > FAR) r.serves[1] = to + 60;
	});
	runs.push(...empties(runs));
	return { routes, runs, signs: signsOf(runs) };
}

/** What drives over which way, with the stops on it. */
function* running(laid: Laid[], made: Made[]): Generator<void, { routes: Route[]; runs: Run[] }> {
	const routes: Route[] = [];
	const runs: Run[] = [];
	for (const [i, { way, dark }] of laid.entries()) {
		yield;
		const { line, from, begins } = made[i]!;
		let route = routes.findIndex((o) => alike(o.line, line));
		if (route < 0) {
			const at = (p: Pt) => nearest(line, p).at;
			const holes = dark
				.filter(([a, b]) => nearest(line, a).d < 2 && nearest(line, b).d < 2)
				.map(([a, b]): [number, number] => [at(a), at(b)]);
			route = routes.push({ line, dark: holes }) - 1;
		}
		const times = way.halts.filter(inWorld).map((h) => h.after);
		runs.push({
			...{ number: way.line, to: way.sign, route, begins, next: [], wait: 0, empty: -1, sign: 0 },
			serves: [-Infinity, Infinity],
			halts: haltsOn(routes[route]!.line, way, from),
			after: times.map((s) => s - times[0]!),
			starts: way.starts.map((m) => m + times[0]! / 60)
		});
	}
	return { routes, runs };
}

/** Trams from and to the depot: wherever one may turn, on the same way as those with passengers. */
function empties(runs: Run[]): Run[] {
	const some = runs.filter((r) => r.begins || r.next.length);
	return some.map((r, i): Run => {
		r.empty = runs.length + i;
		const halts = [r.begins ? { name: '', at: r.wait } : { ...r.halts.at(-1)!, name: '' }];
		return { ...r, number: '', to: EMPTY, halts, after: [0], starts: [], empty: -1 };
	});
}

/** Every sign once, and for each run which it is. */
function signsOf(runs: Run[]): Sign[] {
	const all = new Map<string, number>();
	const signs: Sign[] = [];
	for (const r of runs) {
		const key = `${r.number} ${r.to}`;
		if (!all.has(key)) all.set(key, signs.push({ line: r.number, to: r.to }) - 1);
		r.sign = all.get(key)!;
	}
	return signs;
}

/** Says for every run that ends in a loop which ones a tram can go on as without moving. */
function follow(routes: Route[], runs: Run[], made: Made[]): void {
	const spot = (r: number, s: number) => pointAt(routes[r]!.line, s).p;
	runs.forEach((a, k) => {
		if (!made[k]!.ends) return;
		const end = spot(a.route, Infinity);
		const tail = spot(a.route, lengthOf(routes[a.route]!.line) - TAKEN);
		a.next = runs.flatMap((b, i) =>
			b.begins && dist(end, spot(b.route, TAKEN)) < 0.7 && dist(tail, spot(b.route, 0)) < 0.7
				? [i]
				: []
		);
	});
}
