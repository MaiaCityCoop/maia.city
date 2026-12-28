// Lanes on every street and the curves that join them across a junction. A car drives on the right;
// a bicycle keeps to the edge of a wide street and shares the lane of a narrow one.
import type { Pt } from '../../../city/geo';
import { aside, cut, dist, lengthOf, pointAt, reversed, swing, turn } from './line';
import { Bends, curls, tightest } from './bends';
import type { Edge, Graph, Junction } from './graph';
import { along, Near } from './near';
import { inRegion } from './streets';

export const CAR = 1;
export const BIKE = 2;
export const KMH = 1 / 3.6;

export type Lane = {
	id: number;
	line: Pt[];
	limit: number;
	/** Who may use it: CAR, BIKE or both. */
	use: number;
	rank: number;
	edge: number;
	/** 0 is the lane at the kerb. */
	slot: number;
	/** The junction it comes from and the one it leads to, or -1 where the drawn world ends. */
	from: number;
	to: number;
	name: string;
};
export type Link = Lane & { a: number; b: number; bend: number; junction: number; hidden: boolean };

type Slot = { off: number; use: number; slot: number };

type Road = Pick<Edge, 'width' | 'oneway' | 'rank' | 'contra'>;
/** Metres of a one-way street that belong to buses that come the other way. */
const CONTRA = 3.1;

/** Where cars are parked in side streets: metres from the middle, right of the way it is drawn. */
export function parking({ width, oneway, rank, contra }: Road): number[] {
	if (contra) return [];
	const side = width / 2 - 1.02;
	if (rank > 2) return oneway && width >= 5.8 && width < 8 ? [side] : [];
	if (oneway) return width >= 5.8 && width < 8 ? [side] : [];
	return width >= 9.4 ? [side, -side] : width >= 7.2 ? [side] : [];
}

/** Where the lanes lie on a carriageway, in metres right of its middle as seen by the driver. */
function layout(road: Road, back = false): Slot[] {
	const { width, oneway } = road;
	const half = width / 2;
	if (oneway) {
		if (road.contra && width < 9.6)
			return [{ off: Math.max(half - 1.5, 0.2), use: CAR | BIKE, slot: 0 }];
		if (width < 8) return [{ off: width >= 5.8 ? -(half - 2.25) : 0, use: CAR | BIKE, slot: 0 }];
		const free = road.contra ? CONTRA : 0;
		const room = width - 1.9 - free;
		const n = Math.max(Math.min(Math.round(room / 3.3), 3), 1);
		const cars = Array.from({ length: n }, (_, i) => ({
			off: -half + 0.2 + free + (room / n) * (n - i - 0.5),
			use: CAR,
			slot: i
		}));
		return [{ off: half - 0.75, use: BIKE, slot: -1 }, ...cars];
	}
	if (width >= 9 && road.rank > 2)
		return [
			{ off: half - 0.75, use: BIKE, slot: -1 },
			{ off: Math.min(half - 3, 1.75), use: CAR, slot: 0 }
		];
	// Cars parked on one side push both lanes towards the other.
	if (parking(road).length === 1)
		return [{ off: 1.42 + (back ? 0.98 : -0.98), use: CAR | BIKE, slot: 0 }];
	return [{ off: Math.min(Math.max(width / 4, 1.15), 1.6), use: CAR | BIKE, slot: 0 }];
}

const limitOf = (e: Edge) => (e.rank >= 3 ? 50 : e.rank === 2 ? 30 : 10) * KMH;

/** Says no to a line a car cannot drive: through a wall, or towards a tram. */
export type Unfit = (line: Pt[]) => boolean;

/** A lane as it should lie, or a little beside that where something stands in the way. */
function freeLane(middle: Pt[], off: number, unfit: Unfit): Pt[] | null {
	for (const less of [0, 0.4, 0.8, 1.2, -0.5, -1]) {
		const line = aside(middle, off - less);
		if (!unfit(line)) return line;
	}
	return null;
}

/** Streets mapped side by side can lie closer than two cars are wide; the lesser one gives way. */
class Taken {
	private near = new Near();
	private uses: number[] = [];

	touches(line: Pt[], use: number): boolean {
		let n = 0;
		for (const p of along(line, 0))
			for (const q of this.near.around(p.x, p.z, 2.8)) {
				const bikes = use === BIKE || this.uses[q.path] === BIKE;
				if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 > (bikes ? 1.75 : 2.8) ** 2) continue;
				n++;
				break;
			}
		return n > 2;
	}

	add(line: Pt[], use: number): void {
		for (const p of along(line, this.uses.length)) this.near.add(p);
		this.uses.push(use);
	}
}

function* lanesOf(graph: Graph, unfit: Unfit): Generator<void, Lane[]> {
	const lanes: Lane[] = [];
	const taken = new Taken();
	const order = [...graph.edges].sort(
		(a, b) => b.rank - a.rank || lengthOf(b.line) - lengthOf(a.line)
	);
	for (const e of order) {
		const total = lengthOf(e.line);
		const middle = cut(e.line, e.trim[0], total - e.trim[1]);
		const [from, to] = [graph.at.get(e.from)!.id, graph.at.get(e.to)!.id];
		for (const back of e.oneway ? [false] : [false, true])
			for (const { off, use, slot } of layout(e, back)) {
				const base = back ? reversed(middle) : middle;
				const line = freeLane(base, off, (l) => unfit(l) || taken.touches(l, use));
				if (!line) continue;
				taken.add(line, use);
				lanes.push({
					id: lanes.length,
					line,
					limit: limitOf(e),
					use,
					rank: e.rank,
					edge: e.id,
					slot,
					from: back ? to : from,
					to: back ? from : to,
					name: e.name
				});
			}
		yield;
	}
	return lanes;
}

const start = (l: Lane) => ({ p: l.line[0]!, dir: pointAt(l.line, 0.5).dir });
const end = (l: Lane) => ({ p: l.line.at(-1)!, dir: pointAt(l.line, lengthOf(l.line) - 0.5).dir });

/** Which lane goes where: the kerb lane turns right, the middle lane left, all go straight on. */
function pairs(incoming: Lane[], outgoing: Lane[]): [Lane, Lane, number][] {
	const out: [Lane, Lane, number][] = [];
	const edges = (list: Lane[]) => [...new Set(list.map((l) => `${l.edge}:${l.from}`))];
	const of = (list: Lane[], key: string) => list.filter((l) => `${l.edge}:${l.from}` === key);
	for (const inKey of edges(incoming))
		for (const outKey of edges(outgoing)) {
			const [ins, outs] = [of(incoming, inKey), of(outgoing, outKey)];
			if (ins[0]!.edge === outs[0]!.edge) continue;
			const bend = turn(end(ins[0]!).dir, start(outs[0]!).dir);
			if (Math.abs(bend) > 2.6) continue;
			const cars = (l: Lane) => (l.use & CAR) > 0;
			const [inCars, outCars] = [ins.filter(cars), outs.filter(cars)];
			const [last, lastOut] = [inCars.length - 1, outCars.length - 1];
			const add = (a?: Lane, b?: Lane) => a && b && out.push([a, b, bend]);
			if (bend > 0.6) add(inCars[0], outCars[0]);
			else if (bend < -0.6) add(inCars[last], outCars[lastOut]);
			else for (let i = 0; i <= last; i++) add(inCars[i], outCars[Math.min(i, lastOut)]);
			const [inBike, outBike] = [ins, outs].map((l) => l.find((k) => k.use === BIKE));
			if (inBike || outBike) add(inBike ?? inCars[0], outBike ?? outCars[0]);
		}
	return out;
}

/** Whether a curve between two lanes stays close to the streets of its junction. */
const sensible = (a: Lane, b: Lane, bend: number) => {
	const d = dist(a.line.at(-1)!, b.line[0]!);
	return d > 1.5 && d < 75 && !(Math.abs(bend) > 1.9 && d < 7);
};

/** Radians that a turn may lead astray: once round a small square is still one. */
const CURL = 1.4;

function* linksOf(graph: Graph, lanes: Lane[], unfit: Unfit): Generator<void, Link[]> {
	const links: Link[] = [];
	const bends = new Bends(graph);
	// Where the direct way is shut, nobody turns by driving a loop the other way round first.
	const wrong: Unfit = (line) => unfit(line) || curls(line) > CURL;
	const at = <K extends 'from' | 'to'>(j: Junction, k: K) => lanes.filter((l) => l[k] === j.id);
	const push = (a: Lane, b: Lane, bend: number, junction: number, line: Pt[], hidden = false) =>
		links.push({
			...a,
			id: links.length,
			line,
			limit: Math.min(a.limit, b.limit),
			use: a.use & b.use || (a.use | b.use) & BIKE,
			a: a.id,
			b: b.id,
			bend,
			junction,
			hidden
		});
	for (const j of graph.junctions) {
		for (const [a, b, bend] of pairs(at(j, 'to'), at(j, 'from'))) {
			if (!sensible(a, b, bend)) continue;
			const [p, q] = [end(a), start(b)];
			const line = bends.across(a, b, swing(p.p, p.dir, q.p, q.dir), wrong);
			if (!wrong(line)) push(a, b, bend, j.id, line);
			yield;
		}
		yield;
	}
	const loose = links.filter((l) => {
		if (!(l.use & CAR) || tightest(l.line) > 3.6) return true;
		const other = (k: Link) => k !== l && (k.use & CAR) > 0 && Math.abs(k.bend) < 2;
		return (
			!links.some((k) => k.a === l.a && other(k)) || !links.some((k) => k.b === l.b && other(k))
		);
	});
	links.splice(0, links.length, ...loose);
	yield;
	tunnels(lanes, links, push);
	return links;
}

/** The Altstadtring runs under the Hofgarten: where a wide street stops, it goes on out of sight. */
function tunnels(
	lanes: Lane[],
	links: Link[],
	push: (a: Lane, b: Lane, bend: number, junction: number, line: Pt[], hidden: boolean) => void
): void {
	const leaves = new Set(links.map((l) => l.a));
	const enters = new Set(links.map((l) => l.b));
	const near = (p: Pt) => inRegion([p[0] * 1.02, p[1] * 1.02]);
	const mouths = lanes.filter((l) => l.rank >= 4 && !leaves.has(l.id) && near(l.line.at(-1)!));
	const exits = lanes.filter((l) => l.rank >= 4 && !enters.has(l.id) && near(l.line[0]!));
	for (const a of mouths) {
		const from = end(a);
		const fit = exits
			.filter((b) => b.slot === a.slot)
			.map((b) => {
				const to = start(b);
				const d = dist(from.p, to.p);
				const way: Pt = [(to.p[0] - from.p[0]) / d, (to.p[1] - from.p[1]) / d];
				const off = Math.abs(turn(from.dir, way)) + Math.abs(turn(way, to.dir));
				return { b, d, off, to };
			})
			.filter(({ d, off }) => d > 20 && d < 520 && off < 1.1)
			.sort((p, q) => p.d * (1 + p.off) - q.d * (1 + q.off))[0];
		if (fit) push(a, fit.b, 0, -1, swing(from.p, from.dir, fit.to.p, fit.to.dir), true);
	}
}

export type Net = { lanes: Lane[]; links: Link[]; graph: Graph };

/** A net in which nobody drives: parked cars only have to know where the lanes would be. */
export function* quietNet(graph: Graph, unfit: Unfit): Generator<void, Net> {
	const lanes = yield* lanesOf(graph, unfit);
	return { lanes, links: yield* linksOf(graph, lanes, unfit), graph };
}

/**
 * Lanes and links with every dead end taken out, so a vehicle always has somewhere to go. Where the
 * region ends, a lane that leaves is joined to one that comes in: one car goes, another arrives.
 */
export function* layNet(graph: Graph, unfit: Unfit): Generator<void, Net> {
	let lanes = yield* lanesOf(graph, unfit);
	let links = yield* linksOf(graph, lanes, unfit);
	const rim = (p: Pt) => !inRegion([p[0] * 1.002, p[1] * 1.002]);
	const outs = lanes.filter((l) => rim(l.line.at(-1)!));
	const ins = lanes.filter((l) => rim(l.line[0]!));
	const taken = new Set<number>();
	for (const a of outs) {
		const p = a.line.at(-1)!;
		const b = ins
			.filter((l) => l.use === a.use && !taken.has(l.id))
			.sort((m, n) => score(p, a, m) - score(p, a, n))[0];
		if (!b) continue;
		taken.add(b.id);
		links.push({
			...a,
			id: links.length,
			line: [p, [p[0] + end(a).dir[0] * 8, p[1] + end(a).dir[1] * 8]],
			a: a.id,
			b: b.id,
			bend: 0,
			junction: -2,
			hidden: true
		});
	}
	for (let before = -1; ; yield) {
		const [leaves, enters] = [new Map<number, number>(), new Map<number, number>()];
		for (const l of links) {
			leaves.set(l.a, (leaves.get(l.a) ?? 0) | l.use);
			enters.set(l.b, (enters.get(l.b) ?? 0) | l.use);
		}
		lanes = lanes
			.map((l) => ({ ...l, use: l.use & (leaves.get(l.id) ?? 0) & (enters.get(l.id) ?? 0) }))
			.filter((l) => l.use);
		const use = new Map(lanes.map((l) => [l.id, l.use]));
		links = links
			.map((l) => ({ ...l, use: l.use & (use.get(l.a) ?? 0) & (use.get(l.b) ?? 0) }))
			.filter((l) => l.use);
		const size = [...lanes, ...links].reduce((n, l) => n + l.use, 0);
		if (size === before) break;
		before = size;
	}
	const ids = new Map(lanes.map((l, i) => [l.id, i]));
	return {
		graph,
		lanes: lanes.map((l, id) => ({ ...l, id })),
		links: links.map((l, id) => ({ ...l, id, a: ids.get(l.a)!, b: ids.get(l.b)! }))
	};
}

/** The same street first, then one of the same rank close by. */
const score = (p: Pt, a: Lane, b: Lane) =>
	dist(p, b.line[0]!) + (a.rank === b.rank ? 0 : 400) + (a.slot === b.slot ? 0 : 20);
