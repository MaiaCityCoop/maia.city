// The trams among the people who walk through the city, at the hours when most are about: none
// stands in a street because somebody might cross it, nobody is run over, and whoever wants to ride
// gets on when the timetable says so. The other gates of the traffic drive in streets without people.
import { expect, setDefaultTimeout, test } from 'bun:test';
import { BIKE } from '../engine/traffic/network/lanes';
import type { Spot } from '../engine/traffic/network/paths';
import { headOn } from '../engine/traffic/sim/bus/boxes';
import type { Knots } from '../engine/traffic/sim/knots';
import { BUSES, CARS, VEHICLES } from '../engine/traffic/sim/state';
import { Held, under } from './solid/held';
import { driven, plan, town } from './solid/town';

setDefaultTimeout(400000);

/** Seconds a tram may stand away from a stop and a light: a queue before a crossing dissolves. */
const LONGEST = 40;
/** Metres of a car behind its bumper. */
const CAR = 4.5;
/** Metres of a turning in the open after which it comes onto the rails from the side. */
const JOINS = 4;
/** Minutes that are driven of each hour. The page opens at ten; in the evening the streets are so
 * full that whoever bars a junction holds the trams three streets further back a while later. */
const HOURS = [
	[10, 10, LONGEST],
	[12, 10, LONGEST],
	// Later than ten minutes three trams in a row go first at the points of Karlsplatz.
	[17, 20, 60],
	[18, 30, LONGEST]
] as const;

for (const [hour, minutes, longest] of HOURS)
	test(`no tram stands for long away from a stop and a red light, at ${hour} o'clock`, () => {
		const world = driven();
		world.to(0, hour);
		const held = new Held(world);
		const run = new Set<number>();
		for (let t = 1; t <= minutes * 60; t++) {
			world.to(t, hour);
			held.look(1);
			for (const i of under(world, t, hour)) run.add(i);
		}
		const { many, held: still } = held.mean;
		console.log(
			`${hour} h: ${still.toFixed(1)} of ${many.toFixed(1)} trams held, the longest`,
			`${held.longest} s at ${held.where}; ${run.size} people under a tram that drives`
		);
		expect(held.longest).toBeLessThanOrEqual(longest);
		expect(still / many).toBeLessThan(0.1);
		expect(run.size).toBe(0);
	});

test('nobody waits on the rails, whether for another tram, a cyclist, a car or a light', () => {
	const { on, edge, long, lights } = driven().rounds!;
	const by = town().ways.loops.map(() => [] as number[]);
	for (let k = on.from[plan().rails]!; k < on.loop.length; k++) by[on.loop[k]!]!.push(k);
	const places = [...on.loop].map((l, k) => ({ l, at: edge[k]! }));
	lights.forEach((own, l) => places.push(...own.map(({ from }) => ({ l, at: from }))));
	const bad = places.filter(({ l, at }) => {
		const place = ((at % long[l]!) + long[l]!) % long[l]!;
		return by[l]!.some((j) => place > on.l0[j]! && place < on.l1[j]!);
	});
	console.log(`${bad.length} of ${places.length} places to wait lie on rails`);
	expect(bad).toEqual([]);
});

test('no car stands on the rails while it waits at its line', () => {
	const { lanes, net, stop, zones } = plan();
	const bad: string[] = [];
	for (let lane = 0; lane < lanes; lane++)
		for (let k = zones.from[lane]!; k < zones.from[lane + 1]!; k += 2) {
			const [from, to] = [zones.items[k]!, zones.items[k + 1]!];
			// Where the rails begin at once there is no room for a line before them.
			if (from < 7 || net.lanes[lane]!.use === BIKE) continue;
			if (to > stop[lane]! - CAR && from < stop[lane]!)
				bad.push(`lane ${lane}: line at ${stop[lane]!.toFixed(1)}, rails from ${from} to ${to}`);
		}
	expect(bad).toEqual([]);
});

test('nobody turns into a narrow street that a bus comes out of', () => {
	const { buses, busBase, byBus, lanes, net } = plan();
	const world = driven();
	const { now } = world;
	const was = new Int32Array(VEHICLES).fill(-1);
	const bad: string[] = [];
	for (let t = 1; t <= 600; t++) {
		world.to(t, 18);
		const shut = new Map<number, number>();
		for (let i = CARS; i < CARS + BUSES; i++)
			for (const c of byBus[now.path[i]! - busBase] ?? [])
				if (c.t0 < now.s[i]! - 1 && c.t1 > now.s[i]! && headOn(plan(), c)) shut.set(c.path, i);
		// Whoever rides a bicycle comes after the buses.
		for (let i = 0; i < VEHICLES; i++) {
			if (i >= CARS && i < CARS + BUSES) continue;
			const link = now.path[i]!;
			const lane = link < lanes ? -1 : (net.links[link - lanes]?.b ?? -1);
			const bus = shut.get(lane) ?? -1;
			if (link !== was[i] && bus !== -1 && now.s[i]! < 2)
				bad.push(`${t} s: ${i} before bus ${buses[now.path[bus]! - busBase]!.line} in ${lane}`);
			was[i] = link;
		}
	}
	console.log(`${bad.length} turned into a narrow street in front of a bus`);
	expect(bad).toEqual([]);
});

test('a tram on its own track bars no lane that comes the other way beside it', () => {
	const { byRoute, lanes, paths, rails } = plan();
	const [on, beside] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 })) as [Spot, Spot];
	/** Metres between a place on the track and the lane, or nothing where the two cross. */
	const past = (route: number, t: number, path: number): number => {
		paths.at(rails + route, t, on);
		let near = Infinity;
		for (let s = 0; s <= paths.length[path]!; s += 0.5) {
			paths.at(path, s, beside);
			const far = Math.hypot(on.x - beside.x, on.z - beside.z);
			if (far < near) near = on.dx * beside.dx + on.dz * beside.dz < -0.99 ? far : 0;
		}
		return near;
	};
	/** In a curve the middle of a section leans inwards and needs more: only straight track counts. */
	const straight = (route: number, t0: number, t1: number): boolean => {
		paths.at(rails + route, t0 - 4, on);
		paths.at(rails + route, t1 + 4, beside);
		return on.dx * beside.dx + on.dz * beside.dz > 0.9995;
	};
	const bad: string[] = [];
	for (const list of byRoute)
		for (const { route, path, same, t0, t1 } of list) {
			if (same || path >= lanes || !straight(route, t0, t1)) continue;
			const [from, n] = [t0 + 1, Math.max(1, Math.round((t1 - t0 - 2) / 2))];
			const all = Array.from({ length: n + 1 }, (_, i) =>
				past(route, from + ((t1 - t0 - 2) * i) / n, path)
			);
			// The widest van and a tram need 2.16 metres.
			if (Math.min(...all) > 2.3) bad.push(`track ${route} at ${t0.toFixed(0)}, lane ${path}`);
		}
	console.log(`${bad.length} lanes barred by a tram that only passes beside them`);
	expect(bad).toEqual([]);
});

test('no tram waits for another with its tail where a side street joins its track', () => {
	const { lanes, rails, net, byRoute, tramRails } = plan();
	const { knots, length } = driven().trams as unknown as { knots: Knots; length: Float32Array };
	const longest = Math.max(...length);
	const shut: string[] = [];
	for (const [r, { at }] of knots.holds.entries())
		for (const [k, nose] of at.entries()) {
			const stops = plan().runs.flatMap((run, i) => (run.route === r ? plan().tramStops[i]! : []));
			if (stops.some((s) => Math.abs(s - nose) < 0.5)) continue;
			for (const c of byRoute[r]!) {
				const link = c.path >= lanes && c.path < rails ? net.links[c.path - lanes]! : undefined;
				if (!link || !c.same || c.p0 < JOINS) continue;
				if (c.t0 + 1 < nose && c.t0 + 1 > nose - longest)
					shut.push(`route ${r} at ${nose.toFixed(0)} for knot ${tramRails.knots[r]![k]!.id}`);
			}
		}
	expect(shut).toEqual([]);
});
