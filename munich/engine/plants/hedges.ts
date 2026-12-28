// The hedges of parks and gardens as bodies, each with the outline and the height it is drawn with.
// The map draws many a hedge a hand or more into the wall it ends at. What of it lies in the house
// nobody sees and nobody can walk against, so there its body ends at the wall.
import type { HeightAt } from '../../city/height';
import { type Outline, type Ring, type Walls, within } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import type { Body } from '../body';
import type { Mould } from '../mould';
import { type Plot, readPlots } from './beds';

/** Metres up to which a clipped hedge is stepped over; the ways of people (people/plan/sizes.ts) go
 * by the same number. */
const KNEE = 0.45;
/** Metres that stay between a hedge and the wall it is cut at. */
const SOFT = 0.04;
/** Less than this many square metres of a hedge are none. */
const LEAST = 0.1;

type Edge = readonly [ax: number, az: number, bx: number, bz: number];

const areaOf = (ring: Ring): number =>
	ring.reduce((sum, [x, z], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		return sum + x * v - u * z;
	}, 0) / 2;

/** What of a ring lies to one side of a line. */
function cutAt(ring: Ring, [ax, az, bx, bz]: Edge, way: number): Ring {
	const long = Math.hypot(bx - ax, bz - az) || 1;
	const off = ([x, z]: readonly [number, number]) =>
		((((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long) * way - SOFT) as number;
	const out: Ring = [];
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		const [p, q] = [off(a), off(b)];
		if (p >= 0) out.push(a);
		if (p >= 0 === q >= 0) return;
		const t = p / (p - q);
		out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
	});
	return out;
}

/** Whether a point lies in a house, courtyards left out. */
function inHouse({ ring, holes = [] }: Outline, x: number, z: number): boolean {
	if (!within(ring, x, z)) return false;
	for (const hole of holes) if (within(hole, x, z)) return false;
	return true;
}

/** Corners of a ring and points between them, close enough to notice a wall. */
const along = (ring: Ring): Ring =>
	ring.flatMap(([ax, az], i) => {
		const [bx, bz] = ring[(i + 1) % ring.length]!;
		const n = Math.max(Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5), 1);
		return Array.from({ length: n }, (_, k): [number, number] => [
			ax + ((bx - ax) * k) / n,
			az + ((bz - az) * k) / n
		]);
	});

/** What of a hedge stands before a house: cut along the wall that costs it least. */
function before(ring: Ring, points: Ring, house: Outline): Ring {
	const inside = (own: Ring) => own.filter(([x, z]) => inHouse(house, x, z));
	const lost = inside(points);
	if (!lost.length) return ring;
	// Under a roof or behind the walls all of it is the house's own.
	if (lost.length > points.length * 0.9) return [];
	const way = areaOf(house.ring) > 0 ? 1 : -1;
	let [best, most]: [Ring, number] = [ring, 0];
	for (const wall of wallsAt(house.ring, lost)) {
		const rest = cutAt(ring, wall, way);
		const size = rest.length < 3 ? 0 : Math.abs(areaOf(rest));
		if (size > most && !inside(along(rest)).length) [best, most] = [rest, size];
	}
	return best;
}

/** The walls next to any of these points. */
function wallsAt(ring: Ring, points: Ring): Set<Edge> {
	const walls = ring.map((a, i): Edge => [...a, ...ring[(i + 1) % ring.length]!]);
	return new Set(
		points.map(([x, z]) => {
			let [own, least] = [walls[0]!, Infinity];
			for (const wall of walls) {
				const [ax, az, bx, bz] = wall;
				const [ex, ez] = [bx - ax, bz - az];
				const on = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1);
				const t = Math.min(Math.max(on, 0), 1);
				const d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2;
				if (d < least) [own, least] = [wall, d];
			}
			return own;
		})
	);
}

/** One hedge as whoever walks meets it; nothing where all of it lies in a house. */
function bodyOf({ tall, rings }: Plot, height: HeightAt, walls: Pick<Walls, 'at'>): Body[] {
	const [ring, ...holes] = rings as [Ring, ...Ring[]];
	const ground = ring.map(([x, z]) => height(x, z));
	const [low, high] = [Math.min(...ground) - 0.5, Math.max(...ground) + tall];
	let own = ring;
	const points = along(ring);
	for (const house of new Set(points.flatMap(([x, z]) => walls.at(x, z)))) {
		// A roof over it is not in its way.
		if (house.bottom > 0 && house.base + house.bottom > high) continue;
		own = before(own, own === ring ? points : along(own), house);
		if (own.length < 3) return [];
	}
	if (Math.abs(areaOf(own)) < LEAST) return [];
	return [{ what: 'hedge', rings: [own, ...holes], low, high }];
}

/** All hedges of a map or of some plots, each to be made a body once somebody comes near: a thousand
 * of them at once would hold up the opening of the city. */
export function hedgeMoulds(
	from: Arrays | readonly Plot[],
	height: HeightAt,
	walls: Pick<Walls, 'at'>
): Mould[] {
	const plots = Array.isArray(from)
		? from
		: (from as Arrays).plots
			? readPlots(from as Arrays)
			: [];
	return plots.flatMap((plot: Plot): Mould[] => {
		if (plot.kind !== 'hedge' || plot.tall < KNEE) return [];
		const [xs, zs] = [plot.rings[0]!.map((p) => p[0]), plot.rings[0]!.map((p) => p[1])];
		const [x0, z0, x1, z1] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
		return [
			{
				...{ name: 'hedge', at: [(x0 + x1) / 2, (z0 + z1) / 2] as const },
				...{ reach: Math.hypot(x1 - x0, z1 - z0) / 2, bodies: () => bodyOf(plot, height, walls) }
			}
		];
	});
}
