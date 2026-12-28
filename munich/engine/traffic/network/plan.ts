// The network as the simulation reads it: flat arrays, worked out once. Paths are numbered lanes
// first, then the links across junctions, then the tram routes.
import type { HeightAt } from '../../../city/height';
import type { Baked } from '../../parts';
import { made, pause } from '../../render/queue';
import { buildGraph } from './graph';
import { BIKE, CAR, KMH, type Lane, layNet, type Net, quietNet } from './lanes';
import { sink, unfit } from './around';
import { readLines, readStands } from '../../lines';
import { type BusLine, busesOf, busRoads, busReach, gatesFor, haltsOn, swung } from './buses';
import { type Contact, contactsOf, joinZones, nearOf, walk } from './contacts';
import { lampsOf } from './lamps';
import { Near, type Sample } from './near';
import { Paths, type Spot } from './paths';
import { Signals } from './signals';
import { inGiesing, readProps, readStreets } from './streets';
import { dive, Rails } from './lines/rails';
import { layRoutes, PAST, type Route, type Run, type Sign } from './lines/routes';
import { Service } from './lines/service';

/** Lists of numbers of different lengths, packed end to end. */
export class Lists {
	readonly from: Int32Array;
	readonly items: Int32Array;
	constructor(lists: number[][]) {
		this.from = new Int32Array(lists.length + 1);
		lists.forEach((l, i) => (this.from[i + 1] = this.from[i]! + l.length));
		this.items = new Int32Array(lists.flat());
	}
}

export type Gate = { at: number; junction: number; turn: number };

export type Plan = {
	net: Net;
	/** Streets with parked cars only. */
	quiet: Net;
	paths: Paths;
	signals: Signals;
	/** The ways of the trams over the tracks, and the lines of the timetable that use them. */
	routes: Route[];
	runs: Run[];
	tramSigns: Sign[];
	service: Service;
	tramRails: Rails;
	lanes: number;
	links: number;
	/** First path number of the tram routes. */
	rails: number;
	/** Links that leave a lane, and links that get in each other's way. */
	/** How much traffic each lane draws: a street with three lanes takes more than three times one. */
	draw: Float32Array;
	leaving: Lists;
	conflicts: Lists;
	/** Metres along each link until a car on another link from the same lane is out of the way. */
	split: Float32Array;
	/** Where a vehicle waits on a lane, metres from its start. */
	stop: Float32Array;
	contacts: Contact[];
	/** Contacts by route and by the other path. */
	byRoute: Contact[][];
	byPath: Contact[][];
	/** Track crossings on each path, as pairs of metres: where it begins and ends. */
	zones: Lists;
	gates: Gate[][];
	/** For every run, where the nose of a tram stands at each stop: metres of its route. */
	tramStops: number[][];
	/** The bus lines, the first path number of theirs, and what they share with lanes and links. */
	buses: BusLine[];
	busBase: number;
	byBus: Contact[][];
	busGates: Gate[][];
	/** A bus stop on a lane, metres from its start, or -1. */
	busStop: Float32Array;
};

/** Two links are in each other's way where a car on one would touch a car on the other. */
function* conflictsOf(net: Net, paths: Paths): Generator<void, Lists> {
	const base = net.lanes.length;
	const byJunction = new Map<number, number[]>();
	net.links.forEach((l) => {
		if (l.junction >= 0) byJunction.set(l.junction, [...(byJunction.get(l.junction) ?? []), l.id]);
	});
	const lists: number[][] = net.links.map(() => []);
	const samples = net.links.map((l) => [...walk(paths, base + l.id, 1.2)]);
	yield;
	// The nose of a car swings out in a tight bend.
	const half = ({ use, bend }: Net['links'][number]) =>
		(use === BIKE ? 0.45 : 1.25) + (Math.abs(bend) > 0.5 ? 0.25 : 0);
	for (const ids of byJunction.values()) {
		yield;
		for (let i = 0; i < ids.length; i++)
			for (let k = i + 1; k < ids.length; k++) {
				const [a, b] = [net.links[ids[i]!]!, net.links[ids[k]!]!];
				if (a.a === b.a) continue;
				const r = half(a) + half(b) + 0.12;
				const close = samples[a.id]!.some((p) =>
					samples[b.id]!.some((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < r * r)
				);
				if (!close && a.b !== b.b) continue;
				lists[a.id]!.push(b.id);
				lists[b.id]!.push(a.id);
			}
	}
	return new Lists(lists);
}

function* splitsOf(net: Net, paths: Paths): Generator<void, Float32Array> {
	const base = net.lanes.length;
	const spots: Sample[][] = [];
	for (const l of net.links) {
		spots.push(l.junction < 0 ? [] : [...walk(paths, base + l.id, 1)]);
		if (l.id % 256 === 255) yield;
	}
	const siblings: number[][] = net.lanes.map(() => []);
	for (const l of net.links) siblings[l.a]!.push(l.id);
	const out = new Float32Array(net.links.length);
	for (const [i, l] of net.links.entries()) {
		let far = 2;
		for (const id of siblings[l.a]!) {
			const o = net.links[id]!;
			if (o === l) continue;
			for (const q of spots[o.id]!)
				if (q.s > far && spots[l.id]!.some((p) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 5.3))
					far = q.s;
		}
		out[i] = far + 0.5;
		if (i % 256 === 255) yield;
	}
	return out;
}

/** The stop line lies back far enough that nobody turning touches a car that waits there. */
function* stopsOf(net: Net, paths: Paths): Generator<void, Float32Array> {
	const base = net.lanes.length;
	const near = new Near();
	for (const l of net.links)
		if (l.junction >= 0) for (const s of walk(paths, base + l.id, 1)) near.add(s);
	yield;
	const stopOf = (lane: Lane): number => {
		const length = paths.length[lane.id]!;
		const back = Math.min(length * 0.5, 14);
		let stop = length - 0.4;
		for (const p of walk(paths, lane.id, 1)) {
			if (p.s < length - back) continue;
			const hit = [...near.around(p.x, p.z, 2.5)].some((q) => {
				const link = net.links[q.path - base]!;
				const bikes = link.use === BIKE || lane.use === BIKE;
				const r = bikes ? 1.6 : 2.35;
				return (
					link.a !== lane.id &&
					link.junction === lane.to &&
					(q.x - p.x) ** 2 + (q.z - p.z) ** 2 < r * r
				);
			});
			if (hit) {
				stop = Math.max(p.s - 1.2, length - back);
				break;
			}
		}
		return stop;
	};
	const out = new Float32Array(net.lanes.length);
	for (const [i, lane] of net.lanes.entries()) {
		out[i] = stopOf(lane);
		if (i % 32 === 31) yield;
	}
	return out;
}

/** The ring carries ten times what a side street does. */
const DRAW = [0, 0.4, 1, 4, 8, 8, 8];
function drawOf(net: Net): Float32Array {
	const beside = new Map<string, number>();
	const key = (l: Lane) => `${l.edge}:${l.from}`;
	for (const l of net.lanes) if (l.use & CAR) beside.set(key(l), (beside.get(key(l)) ?? 0) + 1);
	return Float32Array.from(net.lanes, (l) => DRAW[l.rank]! * (beside.get(key(l)) ?? 1) ** 1.3);
}

/** The lights a tram meets: one gate where it enters each signalled junction. */
function gatesOf(
	plan: Pick<Plan, 'net' | 'paths' | 'signals' | 'byRoute' | 'lanes' | 'rails'>
): Gate[][] {
	const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	return plan.byRoute.map((list, r) => {
		const first = new Map<number, number>();
		for (const c of list) {
			const link = plan.net.links[c.path - plan.lanes];
			if (!link || link.junction < 0 || c.same) continue;
			if (!plan.net.graph.junctions[link.junction]!.signalled) continue;
			first.set(link.junction, Math.min(first.get(link.junction) ?? Infinity, c.t0));
		}
		return [...first]
			.map(([junction, t]): Gate => {
				const at = Math.max(t - 3.5, 0);
				plan.paths.at(plan.rails + r, at, spot);
				return { at, junction, turn: plan.signals.turnFor(junction, spot.dx, spot.dz) };
			})
			.sort((a, b) => a.at - b.at);
	});
}

/** The plan in one go, for whoever has no picture to keep moving. */
export const buildPlan = (...given: Parameters<typeof planning>): Plan => made(planning(...given));

type Blocked = (x: number, z: number, r: number) => boolean;
/** Where everybody drives: the lanes of the cars, the tracks and the ways of the buses. */
function* lines(baked: Baked, blocked: Blocked) {
	const streets = yield* pause(readStreets(baked));
	const roads = yield* busRoads(baked, streets);
	const graph = yield* buildGraph(streets, readProps(baked, 'signal'));
	const ways = baked.lines ? readLines(baked.lines) : [];
	const { routes, runs, signs } = yield* layRoutes(streets, ways);
	const fits = yield* pause(unfit(routes, blocked, baked.lines ? readStands(baked.lines) : []));
	const net = yield* layNet(graph, fits);
	const quiet = yield* quietNet(yield* buildGraph(streets, [], inGiesing), fits);
	const buses = yield* busesOf(roads, net, blocked);
	return { net, quiet, routes, runs, signs, buses };
}

/** The plan step by step: all of it is seconds of work. */
export function* planning(baked: Baked, height: HeightAt, blocked: Blocked): Generator<void, Plan> {
	const { net, quiet, routes, runs, signs, buses } = yield* lines(baked, blocked);
	const paths = yield* Paths.of(
		[
			...net.lanes,
			...net.links,
			...routes.map((r) => ({ line: r.line, limit: 45 * KMH, pull: 0.8 })),
			...buses.map((b) => ({ line: b.path, limit: 50 * KMH, pull: 1.5, step: 2 }))
		],
		height
	);
	sink(net, paths);
	yield;
	const signals = yield* pause(new Signals(net, yield* lampsOf(baked)));
	const [lanes, links] = [net.lanes.length, net.links.length];
	const rails = lanes + links;
	routes.forEach((r, i) => dive(paths, rails + i, r.dark));
	buses.forEach((b, i) => {
		const dark = b.gaps.filter((g) => g.tunnel).map((g): [number, number] => [g.from, g.to]);
		dive(paths, rails + routes.length + i, dark);
	});
	const near = yield* nearOf(paths, rails);
	const contacts = yield* contactsOf(paths, rails, routes.length, near);
	joinZones(contacts, rails);
	const byRoute = routes.map((_, r) =>
		contacts.filter((c) => c.route === r).sort((a, b) => a.t0 - b.t0)
	);
	const stop = yield* stopsOf(net, paths);
	const busBase = rails + routes.length;
	const wide = { first: busBase, reach: busReach(net) };
	const beside = yield* contactsOf(paths, rails, buses.length, near, wide);
	const met = swung(beside, paths, busBase, lanes);
	const byBus = buses.map((_, r) => met.filter((c) => c.route === r).sort((a, b) => a.t0 - b.t0));
	for (const c of [...contacts, ...met.filter((c) => !c.same)])
		if (c.path < lanes && c.p0 > 6 && c.p1 > stop[c.path]! - 6.5 && c.p0 < stop[c.path]! + 0.5)
			if (!c.same || c.p1 - c.p0 < 14) stop[c.path] = Math.min(stop[c.path]!, c.p0 - 0.8);
	const byPath: Contact[][] = Array.from({ length: rails + routes.length }, () => []);
	for (const c of contacts) byPath[c.path]!.push(c);
	const zones = byPath.map((list) => {
		const cross = list.filter((c) => !c.same).map((c) => `${c.p0},${c.p1}`);
		return [...new Set(cross)].flatMap((z) => z.split(',').map((v) => Math.round(Number(v))));
	});
	const leaving: number[][] = net.lanes.map(() => []);
	for (const l of net.links) leaving[l.a]!.push(l.id);
	const conflicts = yield* conflictsOf(net, paths);
	const service = yield* pause(new Service(runs, paths, rails));
	const tramRails = yield* Rails.of(paths, rails, routes.length);
	const split = yield* splitsOf(net, paths);
	return {
		...{ net, quiet, paths, signals },
		routes,
		runs,
		tramSigns: signs,
		service,
		tramRails,
		lanes,
		links,
		rails,
		draw: drawOf(net),
		leaving: new Lists(leaving),
		conflicts,
		split,
		stop,
		contacts,
		byRoute,
		byPath,
		zones: new Lists(zones),
		gates: gatesOf({ net, paths, signals, byRoute, lanes, rails }),
		tramStops: runs.map((r) => r.halts.map((h) => h.at + PAST)),
		buses,
		busBase,
		byBus,
		busGates: gatesFor({ net, paths, signals, byBus, busBase, lanes, stop }),
		busStop: haltsOn(net, buses, byBus)
	};
}
