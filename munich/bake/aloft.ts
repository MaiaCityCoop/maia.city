// What stands over the ways instead of on them. The map calls the roof of a platform, a petrol
// station or a bus stop a building; drawn like one it would be a wall across the tracks. Here such a
// roof stands on posts, high enough for whoever drives below it, and a part that begins on the
// second floor leaves the street under it open.
import type { Pt } from '../city/geo';
import { type Ring, within } from '../city/outlines';
import { left, sizeOf } from './apart';
import type { Shell } from './buildings';
import { boundsOf, combine, type Paths, toPath, toRing } from './clip';
import { linesOfRow, type Row, rows } from './source';
import { POST } from './stacked';

/** Half the breadth of a way, and the height that whoever drives there needs under a roof. */
export type Lane = { a: Pt; b: Pt; half: number; high: number; rail?: boolean };
/** Tram wires hang at 5.5 m, those of the railway higher; under a roof both come down. */
const RAILS: Record<string, number> = { standard_gauge: 5.4, tram: 4.6, unknown: 5.4 };
const ROADS: Record<string, readonly [half: number, high: number]> = {
	...{ motorway: [7, 4.7], trunk: [6.5, 4.7], primary: [6, 4.7], secondary: [5, 4.7] },
	...{ tertiary: [4, 4.7], residential: [3.2, 4.5], unclassified: [3.2, 4.5] },
	...{ living_street: [3, 4], service: [1.8, 4.2], unknown: [1.8, 4.2] },
	...{ pedestrian: [0.8, 2.6], footway: [0.8, 2.6], path: [0.8, 2.6], cycleway: [1, 2.8] }
};
const CELL = 24;
const keyOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

const below = (row: Row) =>
	((row.level_rules as { value: number }[] | null) ?? []).some((l) => l.value < 0);

/** Every way in the open and through a house, but none in a tunnel under the ground. */
export function lanesOfMap(): Lanes {
	const list: Lane[] = [];
	for (const row of rows('segment')) {
		const kind = String(row.class);
		const rail = row.subtype === 'rail' ? RAILS[kind] : undefined;
		const road = row.subtype === 'road' ? ROADS[kind] : undefined;
		if ((!rail && !road) || below(row)) continue;
		const [half, high] = road ?? [1.75, rail!];
		for (const line of linesOfRow(row.geometry))
			line.forEach((b, i) => i && list.push({ a: line[i - 1]!, b, half, high, rail: !!rail }));
	}
	return new Lanes(list);
}

export class Lanes {
	private readonly cells = new Map<string, Lane[]>();
	constructor(list: readonly Lane[]) {
		for (const lane of list) {
			const seen = new Set<string>();
			for (const [x, z] of steps(lane, 6)) seen.add(keyOf(x, z));
			for (const key of seen) this.cells.set(key, [...(this.cells.get(key) ?? []), lane]);
		}
	}

	private near(x: number, z: number, reach = CELL): Set<Lane> {
		const out = new Set<Lane>();
		for (const dx of [-reach, 0, reach])
			for (const dz of [-reach, 0, reach])
				for (const lane of this.cells.get(keyOf(x + dx, z + dz)) ?? []) out.add(lane);
		return out;
	}

	/** The height the highest vehicle needs of all that pass under a shape for two metres or more,
	 * or of trains and trams alone. */
	under(rings: Paths, rails = false): number {
		const b = boundsOf(rings);
		const plan = rings.map(toRing) as Ring[];
		const inside = ([x, z]: Pt) => plan.filter((ring) => within(ring, x, z)).length === 1;
		let high = 0;
		const asked = new Set<Lane>();
		for (let x = b.minX; x < b.maxX + CELL; x += CELL)
			for (let z = b.minZ; z < b.maxZ + CELL; z += CELL)
				for (const lane of this.cells.get(keyOf(x, z)) ?? []) asked.add(lane);
		for (const lane of asked)
			if (
				lane.high > high &&
				(lane.rail || !rails) &&
				[...steps(lane, 0.5)].filter(inside).length > 4
			)
				high = lane.high;
		return high;
	}

	/** Whether nobody drives or walks within so many metres. */
	free(x: number, z: number, r: number): boolean {
		for (const { a, b, half } of this.near(x, z)) {
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
			const s = Math.min(Math.max(t, 0), 1);
			if (Math.hypot(a[0] + dx * s - x, a[1] + dz * s - z) < half + r) return false;
		}
		return true;
	}
}

function* steps({ a, b }: Lane, every: number): Generator<Pt> {
	const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / every) || 1;
	for (let i = 0; i <= n; i++)
		yield [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
}

/** What the map itself calls a roof has no walls; its edge is as thick as a beam. */
const ROOFS = new Set(['roof', 'carport']);
const EDGE = 0.5;

/** A roof without its walls on posts of its own, any other house as it is. */
export function onPosts(s: Shell, lanes: Lanes, taken: (x: number, z: number) => boolean): Shell[] {
	// Level 1 is said of many a house with a passage; over rails it is a bridge all the same.
	const level = Number(s.row.level ?? 0);
	// What stands under a roof in the same building has its word from it, but not its level.
	const roof = ROOFS.has(String(s.row.class)) && (!s.part || level > 0);
	const need = roof || level > 0 ? lanes.under(s.rings, !roof && level < 2) : 0;
	if (s.bottom > 0 || (!roof && !need)) return [s];
	const thick = roof ? EDGE : s.top;
	const own = s.guessed ? (s.size > 200 ? 3.4 : 2.7) : s.top - EDGE;
	const bottom = Math.max(roof ? own : 0, need, 2.5);
	const posts = placesOf(s, lanes, taken);
	if (!posts.length) return [s];
	const half = s.size > 500 ? 0.2 : 0.13;
	const row: Row = { ...s.row, height: null, num_floors: null };
	const bare: Row = { ...row, class: 'post', facade_material: null, roof_shape: 'flat' };
	return [
		{ ...s, row: roof ? bare : row, bottom, top: bottom + thick, guessed: false },
		...posts.map(([x, z], k): Shell => {
			const square: Pt[] = [
				[x - half, z - half],
				[x + half, z - half],
				[x + half, z + half],
				[x - half, z + half]
			];
			const rings = [toPath(square)];
			return {
				...{ ...s, row: { ...bare, names: null }, rings, centre: [x, z] },
				...{
					id: `${s.id}${POST}${k}`,
					size: sizeOf(rings),
					top: bottom,
					guessed: false,
					part: true
				}
			};
		})
	];
}

/** Where its posts stand: in rows along it, a step in from the edge and beside whatever drives. */
function placesOf(s: Shell, lanes: Lanes, taken: (x: number, z: number) => boolean): Pt[] {
	const plan = s.rings.map(toRing) as Ring[];
	const ring = plan[0]!;
	const [ux, uz] = lengthways(ring);
	const [us, vs] = [ring.map(([x, z]) => x * ux + z * uz), ring.map(([x, z]) => z * ux - x * uz)];
	const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
	const wide = v1 - v0;
	const off = Math.min(1.2, wide * 0.2);
	const rowsAt = wide < 3.2 ? [v0 + wide / 2] : spread(v0 + off, v1 - off, 10);
	const out: Pt[] = [];
	const fits = (x: number, z: number) =>
		plan.filter((r) => within(r, x, z)).length === 1 && lanes.free(x, z, 0.35) && !taken(x, z);
	for (const u of spread(u0 + off, u1 - off, s.size > 400 ? 11 : 7))
		for (const v of rowsAt)
			for (const aside of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.8, -2.8, 3.5, -3.5]) {
				const [x, z] = [u * ux - (v + aside) * uz, u * uz + (v + aside) * ux];
				if (!fits(x, z)) continue;
				if (!out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2)) out.push([x, z]);
				break;
			}
	return out;
}

/** Places from one end to the other, at most so many metres apart. */
function spread(from: number, to: number, most: number): number[] {
	const n = Math.max(Math.ceil((to - from) / most), 1);
	return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

/** The direction of the longest side. */
function lengthways(ring: Ring): Pt {
	let best: Pt = [1, 0];
	let long = 0;
	ring.forEach(([x, z], i) => {
		const [px, pz] = ring.at(i - 1)!;
		const far = Math.hypot(x - px, z - pz);
		if (far > long) [best, long] = [[(x - px) / far, (z - pz) / far], far];
	});
	return best;
}

/** What is left of a building's outline, without the ground under its parts that a street runs
 * below: the map draws the part from the second floor up, and what is under it is the passage. */
export function passable(rest: Shell[], parts: readonly Shell[], lanes: Lanes): Shell[] {
	const over = new Map<string, Paths>();
	for (const p of parts)
		if (p.bottom > 2.2 && lanes.under(p.rings))
			over.set(p.dice, [...(over.get(p.dice) ?? []), ...p.rings]);
	return rest.flatMap((s) => {
		const open = over.get(s.dice);
		return open ? left(s, combine('minus', s.rings, combine('union', open))) : [s];
	});
}
