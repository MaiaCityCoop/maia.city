// The bus lines on the ground: every way of the timetable laid onto the streets, its stops, what
// it shares with the lanes of the cars, and where a bus turns round at the end of its line.
import type { Pt } from '../../../city/geo';
import { WORLD } from '../../../city/geo';
import { readLines, type Way } from '../../lines';
import type { Baked } from '../../parts';
import { pause } from '../../render/queue';
import { tellBuses } from '../look/paper';
import type { Blocked } from '../sim/bus/clear';
import { follow, type Gap, LaneMap } from '../sim/bus/follow';
import { BusStreets } from '../sim/bus/streets';
import { type Contact, pathAt, trackAt } from './contacts';
import { BIKE, type Net } from './lanes';
import { cut, lengthOf, nearest, pointAt } from './line';
import type { Paths, Spot } from './paths';
import type { Gate, Plan } from './plan';
import type { Street } from './streets';

/** Metres a bus drives at most to turn round, and up to which two stops are the same end. */
const TURN = 1700;
const SAME = 700;
/** Metres of the next way a turning bus follows before it changes over to it. */
const OVER = 34;
/** Metres before the first stop at which it does so: from there it draws near to the kerb. */
const BEFORE = 38;

export type BusHalt = { name: string; at: number; x: number; z: number; after: number };
export type BusLine = {
	line: string;
	sign: string;
	from: string;
	to: string;
	way: Way;
	path: Pt[];
	halts: BusHalt[];
	gaps: Gap[];
	/** Metres at which the line of the timetable begins and ends; before and after it turns round. */
	begins: number;
	ends: number;
	/** Whether its first and its last stop stand inside the world. */
	inside: [boolean, boolean];
	/** The way it takes back, as a number of this list, or -1; and where it gets onto that. */
	next: number;
	onto: number;
	/** Whether the way back begins at the very post where this one ends: then it stays there. */
	stays: boolean;
};

export const within = ([x, z]: Pt, more = 0) =>
	x > WORLD.minX - more && x < WORLD.maxX + more && z > WORLD.minZ - more && z < WORLD.maxZ + more;

/** Which way back a bus takes: the same line, from the stop closest to where it has arrived. */
function partner(ways: Way[], i: number): number {
	const end = ways[i]!.halts.at(-1)!;
	const runs = (w: Way) => w.hourly.reduce((a, b) => a + b, 0);
	const far = (w: Way) => Math.hypot(w.halts[0]!.x - end.x, w.halts[0]!.z - end.z);
	const fit = ways
		.map((w, k) => ({ w, k }))
		.filter(({ w }) => w.line === ways[i]!.line && w.halts[0]!.inside && far(w) < SAME)
		.sort((a, b) => far(a.w) - far(b.w) - (runs(a.w) - runs(b.w)) / 1000);
	return fit[0]?.k ?? -1;
}

/** Whether two ways are trips of the same line from the same stop. */
const begin = (a: Way, b: Way) =>
	a.line === b.line &&
	a.halts[0]!.inside &&
	b.halts[0]!.inside &&
	Math.hypot(a.way[0]![0] - b.way[0]![0], a.way[0]![1] - b.way[0]![1]) < 3;

/** Whether one way goes on where the other ends, at the same post and in the same direction. */
function onward(a: Way, b: Way): boolean {
	const [from, to] = [heading(a.way, lengthOf(a.way) - 1), heading(b.way, 1)];
	const same = from.dir[0] * to.dir[0] + from.dir[1] * to.dir[1] > 0.7;
	return same && Math.hypot(from.p[0] - to.p[0], from.p[1] - to.p[1]) < 4;
}

const heading = (line: Pt[], at: number) => {
	const { p, dir } = pointAt(line, at);
	return { p, dir };
};

/** The streets from the last stop of one way round to the first of the next. */
function back(ways: Way[], i: number, k: number, streets: BusStreets): Pt[] {
	const [from, to] = [ways[i]!.way, ways[k]!.way];
	const way = streets.round(heading(from, lengthOf(from)), heading(to, 0.5), TURN);
	return way.length ? [from.at(-1)!, ...way, to[0]!] : [];
}

/** Drops what doubles back within a few metres, where two parts of a way are joined. */
const clean = (line: Pt[]) =>
	line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) > 0.5);

export type BusRoads = { ways: Way[]; streets: BusStreets };
/** What buses need of the streets before the lanes of the cars are laid: their own lanes. */
export function* busRoads(baked: Baked, roads: Street[]): Generator<void, BusRoads | null> {
	if (!baked.lines) return null;
	const ways = readLines(baked.lines).filter((w) => w.kind === 'bus' && w.way.length > 1);
	yield;
	const streets = yield* new BusStreets().laying(roads);
	for (const w of ways) {
		streets.mark(w.way);
		yield;
	}
	return { ways, streets };
}

/** Where a bus changes from the street round to its way back: before the first stop, so that it
 * comes to the post there like everybody else. Both ways lie on the same street at that place. */
function meet(l: BusLine, to: BusLine): void {
	if (l.stays) {
		const apart = (back: number) => {
			const [a, b] = [pointAt(l.path, l.ends - back).p, pointAt(to.path, to.begins - back).p];
			return Math.hypot(a[0] - b[0], a[1] - b[1]);
		};
		l.onto = to.begins;
		if (Math.max(apart(0), apart(6), apart(12)) > 1) l.next = -1;
		return;
	}
	const end = lengthOf(l.path);
	const at = Math.max(to.begins - BEFORE, Math.min(13, to.begins - 1), 0);
	// Only the last part counts: a way round a square passes the same place twice.
	const from = Math.max(l.ends, end - OVER - (to.begins - at) - 30);
	const near = nearest(cut(l.path, from, end), pointAt(to.path, at).p);
	if (near.d > 2) {
		l.next = -1;
		return;
	}
	l.path = cut(l.path, 0, from + near.at);
	l.onto = at;
}

/** The lines of the timetable, laid; none where the map came without it. */
export function* busesOf(
	roads: BusRoads | null,
	net: Net,
	blocked: Blocked
): Generator<void, BusLine[]> {
	if (!roads) return [];
	const { ways, streets } = roads;
	const lanes = yield* pause(new LaneMap(net));
	yield* streets.joining();
	const next = ways.map((w, i) => (w.halts.at(-1)!.inside ? partner(ways, i) : -1));
	const stays = ways.map((w, i) => next[i]! >= 0 && onward(w, ways[next[i]!]!));
	const round: Pt[][] = [];
	for (let i = 0; i < ways.length; i++)
		round.push(yield* pause(next[i]! < 0 || stays[i] ? [] : back(ways, i, next[i]!, streets)));
	const comes = ways.map((w, i) => (stays[i] ? w.way : round[i]!));
	const lay = function* (w: Way, i: number): Generator<void, BusLine> {
		// Before the first stop it already is on the street, where the bus of the way there arrives:
		// the same for all trips of the line from this stop, for that bus may take any of them.
		const before = (comes.find((r, j) => r.length && begin(ways[next[j]!]!, w)) ?? []).slice(0, -1);
		const early = before.length > 1 ? cut(before, lengthOf(before) - 60, lengthOf(before)) : [];
		const lead = early.length ? lengthOf([...early, w.way[0]!]) : 0;
		const after = round[i]!.length
			? [...round[i]!.slice(1), ...cut(ways[next[i]!]!.way, 1, OVER)]
			: [];
		const told = clean([...early, ...w.way, ...after]);
		const reached = w.halts.filter((h) => h.along >= 0);
		const stops = reached.map((h) => ({ x: h.x, z: h.z, along: h.along + lead }));
		const { line, halts, gaps } = yield* follow(told, stops, streets, lanes, blocked);
		return {
			...{ line: w.line, sign: w.sign, from: w.from, to: w.to, way: w, path: line, gaps },
			halts: reached.map((h, k) => ({ ...h, at: halts[k]! })),
			begins: w.halts[0]!.inside ? halts[0]! : 0,
			ends: w.halts.at(-1)!.inside ? halts.at(-1)! : lengthOf(line),
			inside: [w.halts[0]!.inside, w.halts.at(-1)!.inside],
			next: round[i]!.length || stays[i] ? next[i]! : -1,
			onto: 0,
			stays: stays[i]!
		};
	};
	const lines: BusLine[] = [];
	for (const [i, w] of ways.entries()) lines.push(yield* lay(w, i));
	for (const l of lines) if (l.next >= 0) meet(l, lines[l.next]!);
	tellBuses(lines.map((l) => [l.line, l.sign] as const));
	return lines;
}

/** Metres between a bus and the middle of a path from which they are in each other's way. */
export function busReach(net: Net): (path: number) => number {
	const lanes = net.lanes.length;
	return (path) => ((net.lanes[path] ?? net.links[path - lanes])?.use === BIKE ? 1.85 : 2.36);
}

/** Metres that the nose of a bus swings out where it turns: whoever waits there keeps back. */
const SWING = 2;

/** Leaves the noses of turning buses their room on the ways across the junctions. */
export function swung(met: Contact[], paths: Paths, busBase: number, lanes: number): Contact[] {
	const [a, b]: Spot[] = [0, 0].map(() => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 }));
	for (const c of met) {
		if (c.same || c.path < lanes) continue;
		paths.at(busBase + c.route, Math.max(c.t0 - 4, 0), a!);
		paths.at(busBase + c.route, c.t1 + 4, b!);
		if (a!.dx * b!.dx + a!.dz * b!.dz < 0.9) c.p0 = Math.max(c.p0 - SWING, 0);
	}
	return met;
}

/** The lights a bus meets: where it stops for them, and which turn of the junction is its own. */
export function gatesFor({
	net,
	paths,
	signals,
	byBus,
	busBase,
	lanes,
	stop
}: Pick<Plan, 'net' | 'paths' | 'signals' | 'byBus' | 'busBase' | 'lanes' | 'stop'>): Gate[][] {
	const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	return byBus.map((list, r) => {
		const gates = new Map<number, Gate>();
		// In its lane it waits at the line like everybody else.
		for (const c of list) {
			const lane = c.path < lanes && c.same ? net.lanes[c.path]! : null;
			if (!lane || lane.to < 0 || signals.turnOf[lane.id]! < 0 || c.p1 < stop[lane.id]! - 4)
				continue;
			const at = trackAt(c, stop[lane.id]!);
			gates.set(lane.to * 1000 + Math.round(at / 80), {
				...{ at, junction: lane.to, turn: signals.turnOf[lane.id]! }
			});
		}
		// Elsewhere the first crossing of a junction with lights counts.
		for (const c of list) {
			const link = net.links[c.path - lanes];
			if (!link || link.junction < 0 || c.same) continue;
			if (!net.graph.junctions[link.junction]!.signalled) continue;
			const known = [...gates.values()].some(
				(g) => g.junction === link.junction && g.at > c.t0 - 60 && g.at < c.t0 + 60
			);
			if (known) continue;
			const at = Math.max(c.t0 - 3.5, 0);
			paths.at(busBase + r, at, spot);
			const turn = signals.turnFor(link.junction, spot.dx, spot.dz);
			gates.set(-gates.size - 1, { at, junction: link.junction, turn });
		}
		return [...gates.values()].sort((a, b) => a.at - b.at);
	});
}

/** Where buses stop on each lane at the kerb, so that nobody else stops there. */
export function haltsOn(net: Net, buses: BusLine[], byBus: Contact[][]): Float32Array {
	const out = new Float32Array(net.lanes.length).fill(-1);
	buses.forEach((b, r) => {
		for (const h of b.halts)
			for (const c of byBus[r]!)
				if (c.same && c.path < out.length && net.lanes[c.path]!.slot === 0)
					if (h.at > c.t0 && h.at < c.t1) out[c.path] = pathAt(c, h.at);
	});
	return out;
}
