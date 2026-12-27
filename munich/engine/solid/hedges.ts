// The hedges of parks and gardens as bodies, each with the outline and the height it is drawn with.
// The map draws many a hedge a hand or more into the wall it ends at. What of it lies in the house
// nobody sees and nobody can walk against, so there its body ends at the wall.
import type { Outline, Ring } from '../../city/outlines';
import type { Body } from '../body';
import { Grid } from '../move/grid';
import type { Ground } from '../part';
import { type Plot, readPlots } from '../plants/beds';

/** Metres up to which a clipped hedge is stepped over, and how far twigs give way at its sides. */
const [KNEE, SOFT] = [0.45, 0.04];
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
	let odd = false;
	for (const own of [ring, ...holes])
		for (let i = 0, j = own.length - 1; i < own.length; j = i++) {
			const [[ax, az], [bx, bz]] = [own[i]!, own[j]!];
			if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
		}
	return odd;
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
function before(ring: Ring, house: Outline): Ring {
	const points = along(ring);
	const inside = points.filter(([x, z]) => inHouse(house, x, z));
	if (!inside.length) return ring;
	// Under a roof or behind the walls all of it is the house's own.
	if (inside.length > points.length * 0.9) return [];
	const way = areaOf(house.ring) > 0 ? 1 : -1;
	let [best, most] = [ring, 0];
	house.ring.forEach(([ax, az], i) => {
		const [bx, bz] = house.ring[(i + 1) % house.ring.length]!;
		const rest = cutAt(ring, [ax, az, bx, bz], way);
		const size = rest.length < 3 ? 0 : Math.abs(areaOf(rest));
		if (size <= most || along(rest).some(([x, z]) => inHouse(house, x, z))) return;
		[best, most] = [rest, size];
	});
	return best;
}

const boxOf = (ring: Ring): [number, number, number, number] => {
	const [xs, zs] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
	return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
};

/** The houses each plot touches, by its number. */
function touched(plots: readonly Plot[], list: readonly Outline[]): Map<number, Outline[]> {
	const boxes = new Float32Array(plots.flatMap(({ rings }) => boxOf(rings[0]!)));
	const grid = new Grid(boxes);
	const out = new Map<number, Outline[]>();
	for (const house of list) {
		const [x0, z0, x1, z1] = boxOf(house.ring);
		const r = Math.max(x1 - x0, z1 - z0) / 2;
		const n = grid.near((x0 + x1) / 2, (z0 + z1) / 2, r);
		for (let k = 0; k < n; k++) {
			const i = grid.found[k]!;
			if (boxes[i * 4]! > x1 || boxes[i * 4 + 2]! < x0) continue;
			if (boxes[i * 4 + 1]! > z1 || boxes[i * 4 + 3]! < z0) continue;
			out.set(i, [...(out.get(i) ?? []), house]);
		}
	}
	return out;
}

export function hedges({ baked, height, list }: Ground): Body[] {
	if (!baked?.props?.arrays.plots) return [];
	const plots = readPlots(baked.props.arrays).filter((p) => p.kind === 'hedge' && p.tall >= KNEE);
	const houses = touched(plots, list);
	return plots.flatMap(({ tall, rings: [ring, ...holes] }, i): Body[] => {
		const ground = ring!.map(([x, z]) => height(x, z));
		const [low, high] = [Math.min(...ground) - 0.5, Math.max(...ground) + tall];
		let own = ring!;
		for (const house of houses.get(i) ?? []) {
			// A roof over it and a cellar under it are not in its way.
			if (house.bottom > 0 && house.base + house.bottom > high) continue;
			own = before(own, house);
			if (own.length < 3) return [];
		}
		if (Math.abs(areaOf(own)) < LEAST) return [];
		return [{ what: 'hedge', rings: [own, ...holes], low, high }];
	});
}
