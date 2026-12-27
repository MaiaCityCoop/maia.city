// Fixed things against each other, and against the ways of whoever moves: the carriageways, the
// tracks, the cycle lanes, the gateways into the yards and the ways of people on foot.
import type { Pt } from '../../city/geo';
import { isPost } from '../../engine/body';
import { housesOf } from '../../engine/solid/register';
import { BIKE, CAR } from '../../engine/traffic/network/lanes';
import { SIZE, TRAM } from '../../engine/traffic/sim/kinds';
import { placeIn, waysIn } from '../../engine/yards/plan';
import { Grid } from '../../engine/move/grid';
import { once } from '../standing/town';
import type { Fault } from './lists';
import { depth, hits, type Turned } from './shape';
import { baked, bodies, height, type Near, plan, town, walls } from './town';

/** The grid of the walker himself: it makes no garbage, so everybody can ask it twice a second. */
export const grid = once(() => {
	const boxes = new Float32Array(bodies().length * 4);
	bodies().forEach(({ x, z, r }, i) => void boxes.set([x - r, z - r, x + r, z + r], i * 4));
	return new Grid(boxes);
});
/** Everything fixed near a place; the bodies of the houses come too. */
export function around(x: number, z: number, r: number): Near[] {
	const [all, known] = [bodies(), grid()];
	const n = known.near(x, z, r);
	const out: Near[] = [];
	for (let k = 0; k < n; k++) {
		const b = all[known.found[k]!]!;
		if (Math.abs(b.x - x) < b.r + r && Math.abs(b.z - z) < b.r + r) out.push(b);
	}
	return out;
}
/** The name of a body; a house tells its number on the map, which its walls and roof have too. */
export const nameOf = (b: Near) => {
	const { of, what } = b.body;
	return of === 'houses' ? `house ${houseOf(b)}` : `${of}: ${what}`;
};
const numbers = once(() => {
	// The register begins with the houses, in this very order.
	const all = housesOf(walls.list);
	return new Map(bodies().flatMap((b, i) => (house(b) ? [[b, all[i]!.i] as const] : [])));
});
export const houseOf = (b: Near): number => numbers().get(b) ?? -1;
const house = (b: Near) => b.body.of === 'houses';

/** Pairs of fixed things that stand in each other deeper than `least`: [houses, others]. */
export function crossing(least: number): { houses: Fault[]; others: Fault[] } {
	const out = { houses: [] as Fault[], others: [] as Fault[] };
	const order = new Map(bodies().map((b, i) => [b, i]));
	for (const a of bodies())
		for (const b of around(a.x, a.z, a.r)) {
			if (order.get(b)! <= order.get(a)!) continue;
			const both = house(a) && house(b);
			// A house and what hangs over the way through it are one.
			if (both && houseOf(a) === houseOf(b)) continue;
			// The fair is there in autumn only, and tables are taken in for the winter.
			const [p, q] = [a.body.seasons, b.body.seasons];
			if (p && q && !p.some((season) => q.includes(season))) continue;
			// A bicycle stands with its frame round the hoop it is locked to.
			if ([a.body.what, b.body.what].sort().join() === 'bicycle,rack') continue;
			// Pieces of one asset may touch: a table has its bench, a railing its next post.
			if (!both && a.body.of === b.body.of && a.body.what === b.body.what && !isPost(a.body))
				continue;
			const much = depth(a, b);
			if (much <= (both ? Math.max(least, 0.25) : least)) continue;
			const [small, big] = a.r < b.r ? [a, b] : [b, a];
			out[both ? 'houses' : 'others'].push({
				x: small.x,
				z: small.z,
				much,
				what: `${nameOf(small)} in ${nameOf(big)}`
			});
		}
	return out;
}

/** One fault for each body, the worst that was found of it. */
class Worst {
	private readonly known = new Map<Near, Fault>();
	add(b: Near, much: number, way: string): void {
		const was = this.known.get(b);
		if (was && was.much >= much) return;
		const at = isPost(b.body) || b.r < 6 ? '' : ' (a long one)';
		this.known.set(b, { x: b.x, z: b.z, much, what: `${nameOf(b)}${at} on ${way}` });
	}
	list(): Fault[] {
		return [...this.known.values()];
	}
}

/** What stands in the band somebody moves in: `wide` half its breadth, `tall` its height. */
function along(line: Iterable<Pt>, wide: number, tall: number, way: string, into: Worst): void {
	let last: Pt | null = null;
	for (const p of line) {
		if (last) {
			const [dx, dz] = [p[0] - last[0], p[1] - last[1]];
			const long = Math.hypot(dx, dz);
			if (long < 0.05) continue;
			const [x, z] = [(p[0] + last[0]) / 2, (p[1] + last[1]) / 2];
			const y = height(x, z);
			const box: Turned = {
				...{ x, z, fx: dx / long, fz: dz / long, half: long / 2, wide },
				...{ low: y + 0.35, high: y + tall }
			};
			for (const b of around(x, z, long / 2 + wide)) {
				const much = hits(box, b);
				if (much > 0.05) into.add(b, much, way);
			}
		}
		last = p;
	}
}

function pathPoints(path: number, step = 3): Pt[] {
	const { paths } = plan();
	const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	const long = paths.length[path]!;
	const n = Math.max(Math.ceil(long / step), 1);
	return Array.from({ length: n + 1 }, (_, i): Pt => {
		const { x, z } = paths.at(path, (long * i) / n, spot);
		return [x, z];
	});
}

/** Every fixed thing in a lane of cars, in a lane of bicycles and beside the tracks of the tram. */
export function onLanes(): { cars: Fault[]; bikes: Fault[]; trams: Fault[]; buses: Fault[] } {
	const p = plan();
	const [cars, bikes, trams, buses] = [new Worst(), new Worst(), new Worst(), new Worst()];
	const say = (name: string, what: string) => (name ? `${what} of ${name}` : what);
	for (let i = 0; i < p.rails; i++) {
		const link = i < p.lanes ? null : p.net.links[i - p.lanes]!;
		if (link?.hidden) continue;
		const lane = link ?? p.net.lanes[i]!;
		if (lane.use & CAR) along(pathPoints(i), 0.95, 1.6, say(lane.name, 'a lane'), cars);
		else if (lane.use & BIKE)
			along(pathPoints(i), 0.35, 1.8, say(lane.name, 'a cycle lane'), bikes);
	}
	p.routes.forEach((_, k) =>
		along(pathPoints(p.rails + k), TRAM.width / 2, TRAM.height, 'a track of the tram', trams)
	);
	for (const l of p.buses) {
		// Under Paul-Heyse-Straße a bus is below what stands on the street; the rest of its way counts.
		const under = l.gaps.filter((g) => g.tunnel);
		let [at, open] = [0, [] as Pt[]];
		const drive = () =>
			along(open, SIZE.bus.width / 2, SIZE.bus.height, `the way of bus ${l.line}`, buses);
		l.path.forEach((q, i) => {
			const last = l.path[i - 1];
			if (last) at += Math.hypot(q[0] - last[0], q[1] - last[1]);
			if (!under.some((g) => at > g.from && at < g.to)) return void open.push(q);
			drive();
			open = [];
		});
		drive();
	}
	return { cars: cars.list(), bikes: bikes.list(), trams: trams.list(), buses: buses.list() };
}

/** What shuts a gateway into a yard, a metre before its mouth to a metre behind it. */
export function inGateways(): { faults: Fault[]; ways: number } {
	const out = new Worst();
	const ways = waysIn(baked.buildings.arrays, height);
	for (const way of ways) {
		const n = Math.max(Math.ceil((way.length + 2) / 1.5), 1);
		const line = Array.from({ length: n + 1 }, (_, i) =>
			placeIn(way, -1 + ((way.length + 2) * i) / n, 0)
		);
		along(line, 0.3, 1.8, `the gateway at ${way.from.map((v) => v.toFixed(0)).join(',')}`, out);
	}
	return { faults: out.list(), ways: ways.length };
}

/** What stands in the lanes people walk in. */
export function onFoot(): { faults: Fault[]; metres: number } {
	const out = new Worst();
	const { at, loops } = town().ways;
	let metres = 0;
	for (const { start, count, step, name } of loops) {
		metres += count * step;
		const line = Array.from({ length: count + 1 }, (_, i): Pt => {
			const p = (start + (i % count)) * 4;
			return [at[p]!, at[p + 2]!];
		});
		along(line, 0.2, 1.75, `the way of people${name ? ` in ${name}` : ''}`, out);
	}
	return { faults: out.list(), metres };
}
