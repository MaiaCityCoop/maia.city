// Holds the buses to the official timetable: every line and direction on its own streets, every stop
// served in its order, the right number and end on the boards, and as many buses as the hour has.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { WORLD } from '../city/geo';
import { Walls } from '../city/outlines';
import { headway, readLines, type Way } from '../engine/lines';
import type { Baked } from '../engine/parts';
import { BUS_LINES, boardOf } from '../engine/traffic/look/paper';
import type { BusLine } from '../engine/traffic/network/buses';
import { even, lengthOf, nearest, pointAt } from '../engine/traffic/network/line';
import { along, Near } from '../engine/traffic/network/near';
import { buildPlan, type Plan } from '../engine/traffic/network/plan';
import { carPose, newPose } from '../engine/traffic/sim/pose';
import { BUSES, CARS } from '../engine/traffic/sim/state';
import { World } from '../engine/traffic/sim/world';
import { asset, ground, outlines } from './read';

setDefaultTimeout(300_000);
/** Metres a bus may be beside the official way: that runs along the middle of the street. */
const BESIDE = 12;
/** Ways the files give no line for: the regional buses. No way is made up for them. */
const NO_WAY = ['220', '470', 'X200', 'X204'];

let ways: Way[];
let plan: Plan;
let walls: Walls;

beforeAll(() => {
	walls = new Walls(outlines().list);
	const baked = {
		streets: asset('streets'),
		props: asset('props'),
		lines: asset('lines')
	} as unknown as Baked;
	ways = readLines(baked.lines!).filter((w) => w.kind === 'bus');
	plan = buildPlan(baked, ground(), (x, z, r) => walls.blocks(x, z, r));
});

const inside = ([x, z]: readonly [number, number], by = 0) =>
	x > WORLD.minX + by && x < WORLD.maxX - by && z > WORLD.minZ + by && z < WORLD.maxZ - by;
const nameOf = (l: BusLine) => `${l.line} ${l.from} - ${l.to}`;

test('every bus line of the timetable has its way, both there and back', () => {
	const missing = ways.filter((w) => !plan.buses.some((l) => l.way.starts === w.starts));
	const without = new Set(missing.map((w) => w.line));
	expect([...new Set(ways.map((w) => w.line))].length).toBeGreaterThanOrEqual(35);
	for (const w of plan.buses) expect(w.way.way.length).toBeGreaterThan(1);
	expect([...without].sort()).toEqual(NO_WAY);
	// Line by line the same directions as in the file, each with the ends it names.
	const told = (list: { line: string; from: string; to: string }[]) =>
		[...new Set(list.map((w) => `${w.line}: ${w.from} - ${w.to}`))].sort();
	expect(told(plan.buses)).toEqual(told(ways.filter((w) => !NO_WAY.includes(w.line))));
});

test('each keeps to its official way, stop after stop', () => {
	const wrong: string[] = [];
	for (const l of plan.buses) {
		const line = even(l.path, 5);
		const long = lengthOf(l.path);
		line.forEach((p, i) => {
			const at = (i / (line.length - 1)) * long;
			if (!inside(p) || at < l.begins || at > l.ends) return;
			const { d } = nearest(l.way.way, p);
			if (d > BESIDE) wrong.push(`${nameOf(l)}: ${d.toFixed(0)} m beside at ${p.map(Math.round)}`);
		});
		const all = l.way.halts.filter((h) => h.along >= 0);
		expect(l.halts.map((h) => h.name)).toEqual(all.map((h) => h.name));
		l.halts.forEach((h, k) => {
			if (k && h.at <= l.halts[k - 1]!.at + 5) wrong.push(`${nameOf(l)}: ${h.name} out of turn`);
			const { d } = nearest(l.path, [h.x, h.z]);
			if (inside([h.x, h.z]) && d > 14)
				wrong.push(`${nameOf(l)}: ${h.name} ${d.toFixed(0)} m away`);
		});
	}
	expect(wrong).toEqual([]);
});

test('a gap in our streets has a name, and no gap is long', () => {
	const gaps = plan.buses.flatMap((l) =>
		l.gaps
			.filter((g) => inside(even(l.path, 1)[Math.round((g.from + g.to) / 2)] ?? [1e9, 0]))
			.map((g) => ({ name: g.name, long: g.to - g.from }))
	);
	for (const g of gaps) {
		expect(g.name).not.toBe('');
		expect(g.long).toBeLessThan(520);
	}
});

test('the boards show the number and the end of the line', () => {
	for (const l of plan.buses)
		expect(BUS_LINES[boardOf(l.line, l.sign)]).toEqual([l.line, l.way.sign]);
});

/** How many buses the timetable has on the drawn part of all lines at a second of the day. */
function planned(second: number): number {
	let n = 0;
	for (const l of plan.buses) {
		const [first, last] = [l.halts[0]!, l.halts.at(-1)!];
		for (const m of l.way.starts)
			for (const day of [0, 86400]) {
				const at = second + day - m * 60;
				if (at >= first.after && at <= last.after) n++;
			}
	}
	return n;
}

test.each([[8], [13], [23], [3]])('at %d o clock as many as the timetable has', (hour) => {
	const world = new World(plan);
	world.to(0, hour);
	const { now, buses } = world;
	const running = () => {
		let n = 0;
		for (let i = CARS; i < CARS + BUSES; i++) {
			const l = buses.lineOf(i);
			// On its line, not on the way round to the next one.
			if (l && !(l.inside[0] && now.served[i] === 0) && now.s[i]! <= l.ends + 1) n++;
		}
		return n;
	};
	const [from, to] = [running(), planned(hour * 3600)];
	expect(Math.abs(from - to)).toBeLessThanOrEqual(Math.max(4, to * 0.12));
	const seen = new Map<number, { path: number; served: number }>();
	const wrong: string[] = [];
	const pose = newPose();
	for (let t = 0.2; t <= 420; t += 0.2) {
		world.to(t, hour);
		for (let i = CARS; i < CARS + BUSES; i++) {
			const l = buses.lineOf(i);
			const was = seen.get(i);
			if (!l) {
				seen.delete(i);
				continue;
			}
			const [path, served] = [now.path[i]!, now.served[i]!];
			if (was?.path === path && served !== was.served) {
				const halt = l.halts[was.served];
				// A ring line whose last post is its first goes on there: its last stop counts as made
				// only if the bus stands at that very post when the count starts anew.
				const ring = l.stays && plan.buses[l.next] === l && was.served === l.halts.length - 1;
				const at = ring && served === 0 ? l.halts[0]!.at : halt?.at;
				const next = ring || !halt ? 0 : was.served + 1;
				if (served !== next) wrong.push(`${nameOf(l)} left out ${halt?.name}`);
				else if (at !== undefined && Math.abs(at - now.s[i]!) > 2)
					wrong.push(`${nameOf(l)} missed ${halt?.name}`);
			}
			seen.set(i, { path, served });
			carPose(world, i, 'bus', pose);
			// Nobody is put back to where the plan would have it: it drives there, or is late.
			expect(now.v[i]!).toBeLessThan(50 / 3.6 + 0.6);
		}
	}
	expect(wrong).toEqual([]);
	expect(buses.missed).toBe(0);
	const after = planned(hour * 3600 + 420);
	expect(Math.abs(running() - after)).toBeLessThanOrEqual(Math.max(5, after * 0.15));
	// Whoever should have left has left, or its bus is late by one round at most.
	const due = plan.buses.map((l) => Math.ceil(420 / headway(l.way, hour)) + 1);
	plan.buses.forEach((l, n) => {
		if (now.busOwed[n]! > due[n]!) wrong.push(`${nameOf(l)} waits for ${now.busOwed[n]} buses`);
	});
	expect(wrong).toEqual([]);
});

test.each([[8], [13]])('at %d o clock buses leave every end and none blocks a street', (hour) => {
	const world = new World(plan);
	const { now, buses } = world;
	const left = plan.buses.map(() => 0);
	const was = new Int32Array(CARS + BUSES).fill(-1);
	const still = new Int32Array(CARS + BUSES);
	const stuck = new Set<string>();
	world.to(0, hour);
	// Who made room for the next bus and left a little before its time is on its way already.
	const early = plan.buses.map((_, n) => Math.max(-now.busOwed[n]!, 0));
	for (let t = 0; t <= 900; t++) {
		world.to(t, hour);
		for (let i = CARS; i < CARS + BUSES; i++) {
			const l = buses.lineOf(i);
			if (!l) {
				was[i] = -1;
				continue;
			}
			const n = now.path[i]! - plan.busBase;
			if (now.served[i] === 1 && was[i] !== 1) left[n]!++;
			was[i] = now.served[i]!;
			still[i] = now.v[i]! < 0.1 && now.halt[i]! <= 0 ? still[i]! + 1 : 0;
			// Longer than two rounds of the lights: then it is a jam, not a wait.
			if (still[i]! > 240) stuck.add(`${nameOf(l)} before ${l.halts[now.served[i]!]?.name}`);
		}
	}
	const { pools, times } = buses.depot;
	const short = plan.buses.flatMap((l, n) => {
		if (!l.inside[0] || Math.min(...pools[n]!) < n) return [];
		const due = pools[n]!.flatMap((k) => times[k]!.hours[hour]!).filter((s) => s < 840).length;
		const gone = pools[n]!.reduce((sum, k) => sum + left[k]! + early[k]!, 0);
		return gone < due - 1 || (due > 0 && !gone)
			? [`${l.line} from ${l.from}: ${gone} of ${due}`]
			: [];
	});
	expect(short).toEqual([]);
	expect([...stuck]).toEqual([]);
});

test('at a stop the doors shut once, however early a bus is for its time', () => {
	const world = new World(plan);
	const { now, buses } = world;
	const was = Array.from({ length: CARS + BUSES }, () => ({ path: -1, served: 0, halt: 0 }));
	const again = new Set<string>();
	let shut = 0;
	world.to(0, 12);
	for (let t = 0.2; t <= 600; t += 0.2) {
		world.to(t, 12);
		for (let i = CARS; i < CARS + BUSES; i++) {
			const [l, old, path, served, halt] = [
				buses.lineOf(i),
				was[i]!,
				now.path[i]!,
				now.served[i]!,
				now.halt[i]!
			];
			const same = old.path === path && old.served === served && old.halt > 0;
			if (l && same && halt > old.halt) again.add(`${nameOf(l)}: ${l.halts[served]?.name}`);
			if (old.halt > 0 && halt <= 0) shut++;
			Object.assign(old, { path, served, halt });
		}
	}
	expect(shut).toBeGreaterThan(200);
	expect([...again]).toEqual([]);
});

test('trips of one line from one stop share the buses that wait there', () => {
	const { pools } = new World(plan).buses.depot;
	const apart: string[] = [];
	plan.buses.forEach((a, n) =>
		plan.buses.forEach((b, k) => {
			if (k <= n || a.line !== b.line || !a.inside[0] || !b.inside[0]) return;
			const [p, q] = [a.halts[0]!, b.halts[0]!];
			if (Math.hypot(p.x - q.x, p.z - q.z) < 1 && !pools[n]!.includes(k))
				apart.push(`${nameOf(a)} and ${nameOf(b)}`);
		})
	);
	expect(apart).toEqual([]);
});

test('on the bed of the tram a bus keeps clear of the trams that come', () => {
	const near = new Near();
	plan.routes.forEach((r, k) => {
		for (const q of along(even(r.line, 1), k)) near.add(q);
	});
	const close = new Set<string>();
	for (const l of plan.buses)
		for (const p of along(even(l.path, 2), 0)) {
			// Not on the outermost metres, where the tracks of a junction are cut off by the map's edge.
			if (!inside([p.x, p.z], 30) || p.s < l.begins || p.s > l.ends) continue;
			for (const q of near.around(p.x, p.z, 2.4))
				if (p.dx * q.dx + p.dz * q.dz < -0.95)
					close.add(`${l.line} at ${Math.round(p.x / 20) * 20},${Math.round(p.z / 20) * 20}`);
		}
	expect([...close]).toEqual([]);
});

test('no bus drives through a house', () => {
	const found = new Set<string>();
	for (const l of plan.buses)
		for (const p of even(l.path, 4)) {
			if (!inside(p) || !walls.blocks(p[0], p[1], 0.9)) continue;
			const { at } = nearest(l.path, p);
			if (l.gaps.some((g) => g.tunnel && at > g.from && at < g.to)) continue;
			// Where the official way itself goes under a house, the map has no hole in it for the street.
			const way = pointAt(l.way.way, nearest(l.way.way, p).at).p;
			if (nearest(l.way.way, p).d < BESIDE && walls.blocks(way[0], way[1], 0.1)) continue;
			const turns = at < l.begins || at > l.ends ? 'turning round' : 'on its way';
			found.add(`${l.line} ${turns}: ${Math.round(p[0] / 20) * 20},${Math.round(p[1] / 20) * 20}`);
		}
	expect([...found]).toEqual([]);
});
