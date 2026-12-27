// The back door of a yard: where the stair of the house comes out, opposite the gateway or beside
// it, between two windows of the ground floor. Everybody who lives there goes through it.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { outward } from '../../facades/bodies';
import { type House, pick, type Stretch } from '../../facades/houses';
import { type Front, frontsOf } from '../../facades/layout';
import { columnAt } from '../../facades/rhythm';
import { mouthsOf, type Opened, type WayIn, type Yard } from '../plan';

export type Door = {
	yard: Yard;
	way: WayIn;
	house: House;
	/** Its middle on the face of the wall, and one metre out of the wall. */
	at: Pt;
	out: Pt;
	/** The height of its sill, as the city counts them: the floor of the house, or the yard's. */
	sill: number;
};
type Wall = { h: House; s: Stretch; x: number; z: number };

/** Squares in which the walls of yards are looked up, and how far from its gateway a door may be. */
const CELL = 24;
const [LEAST, MOST] = [5, 27] as const;
/** A door needs this much wall, and a real house over it. */
const WIDE = 4;
const TALL = 5.2;
/** Walls that are asked per yard, the best first. */
const ASKED = 5;

/** Houses with flats: they have a stair, and it has a door to the yard. */
const HOMES = new Set(['rich', 'plain', 'rebuilt']);

/** Every wall that looks into a yard and is long enough for a door. */
function wallsOf(houses: readonly House[]): Map<number, Wall[]> {
	const cells = new Map<number, Wall[]>();
	for (const h of houses) {
		if (h.bottom > 0.5 || h.eaves < TALL || !HOMES.has(h.style)) continue;
		for (const ring of h.rings)
			for (const s of ring) {
				if (s.facing !== 'yard' || s.length < WIDE || s.cover > 1) continue;
				const [x, z] = [(s.ax + s.bx) / 2, (s.az + s.bz) / 2];
				const key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
				const cell = cells.get(key);
				if (cell) cell.push({ h, s, x, z });
				else cells.set(key, [{ h, s, x, z }]);
			}
	}
	return cells;
}

/** How well a wall suits: before whoever comes in, and not at the far end of a long yard. */
export function suits({ s, x, z }: Pick<Wall, 's' | 'x' | 'z'>, { to, dir }: WayIn): number {
	const [dx, dz] = [x - to[0], z - to[1]];
	const far = Math.hypot(dx, dz);
	if (far < LEAST || far > MOST) return -1;
	const [nx, , nz] = outward(s);
	const faces = -(dx * nx + dz * nz) / far;
	const ahead = (dx * dir[0] + dz * dir[1]) / far;
	return faces < 0.15 ? -1 : faces + 0.6 * ahead + 0.5 * (1 - Math.abs(far - 12) / 15);
}

/**
 * Where a wall has its back door, in metres along the front, or null: between two windows of the
 * ground floor and beside the gateways, which are `open`. Whoever draws the door and whoever walks
 * out of it both ask here, so they always mean the same place.
 */
export function backDoorAt(
	h: House,
	f: Front,
	s: Stretch,
	from: number,
	open: readonly (readonly [number, number])[]
): number | null {
	// A front with shops, or one that looks to a street as well, has its house's own door already.
	if (!HOMES.has(h.style) || f.facing !== 'yard' || f.cover >= 1) return null;
	if (f.grid.columns < 2 || s.length <= 4) return null;
	// A yard's ground floor has a window in every column.
	const windows = f.grid.first > 0 ? 0 : f.grid.columns;
	const holes = Array.from({ length: windows }, (_, c) => columnAt(f.grid, c));
	// The middle of the wall first, then ever farther to both sides.
	const first = 0.3 + 0.4 * pick(h.seed, 300 + Math.round(from));
	for (let k = 0; k < 14; k++) {
		const u = (first + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.09) * s.length;
		if (u < 0.8 || u > s.length - 0.8) continue;
		if (open.some(([a, b]) => u - 0.8 < b && u + 0.8 > a)) continue;
		if (holes.some((o) => Math.abs(o.u - from - u) < o.hx + 0.62)) continue;
		return from + u;
	}
	return null;
}

/** All back doors of a house: the wall each is in, its middle on the wall's face, and out of it. */
export function* backDoorsOf(
	h: House,
	by: ReadonlyMap<number, Opened[]>
): Generator<{ s: Stretch; at: Pt; out: Pt }> {
	const flat = h.rings.flat();
	for (const f of frontsOf(h)) {
		let from = 0;
		for (const s of f.stretches) {
			const open = (by.get(h.i) ?? [])
				.filter(({ mouth }) => flat[mouth.stretch] === s)
				.map(({ way, mouth }) => {
					const half = way.wide / 2 + 0.35;
					return [mouth.u - half, mouth.u + half] as const;
				});
			const u = backDoorAt(h, f, s, from, open);
			const [nx, , nz] = outward(s);
			if (u !== null) {
				const k = (u - from) / s.length;
				yield { s, at: [s.ax + (s.bx - s.ax) * k, s.az + (s.bz - s.az) * k], out: [nx, nz] };
			}
			from += s.length;
		}
	}
}
/** The place of a wall's door in the city. */
function doorOn({ h, s }: Wall, by: ReadonlyMap<number, Opened[]>): Pt | null {
	for (const door of backDoorsOf(h, by)) if (door.s === s) return door.at;
	return null;
}

/** Whether one can walk straight from one place to the other. */
export function straight(free: (x: number, z: number) => boolean, a: Pt, b: Pt): boolean {
	const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.45);
	for (let i = 0; i <= n; i++)
		if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
	return true;
}

/** Where somebody stands who has just come through a way, or out of a door. */
export const before = ({ at, out }: Pick<Door, 'at' | 'out'>, far = 0.95): Pt => [
	at[0] + out[0] * far,
	at[1] + out[1] * far
];
export const within = ({ to, dir }: WayIn, far = 1.1): Pt => [
	to[0] + dir[0] * far,
	to[1] + dir[1] * far
];

/** One door for every yard that has a house with a wall for it, in sight of its gateway. */
export function doorsOf(
	houses: readonly House[],
	ways: readonly WayIn[],
	yards: readonly Yard[],
	free: (x: number, z: number) => boolean,
	height: HeightAt
): Door[] {
	const cells = wallsOf(houses);
	const by = new Map(yards.map((y) => [y.id, y]));
	const mouths = mouthsOf(ways);
	const seen = new Set<number>();
	const taken = new Set<string>();
	return ways.flatMap((way): Door[] => {
		const yard = by.get(way.yard);
		if (!yard || seen.has(yard.id)) return [];
		const [i0, j0] = [Math.floor(way.to[0] / CELL), Math.floor(way.to[1] / CELL)];
		const near: { wall: Wall; good: number }[] = [];
		for (let i = i0 - 2; i <= i0 + 2; i++)
			for (let j = j0 - 2; j <= j0 + 2; j++)
				for (const wall of cells.get(i * 4096 + j) ?? []) {
					const good = suits(wall, way);
					if (good > 0) near.push({ wall, good });
				}
		near.sort((a, b) => b.good - a.good);
		for (const { wall } of near.slice(0, ASKED)) {
			const at = doorOn(wall, mouths);
			if (!at || taken.has(at.join())) continue;
			const [nx, , nz] = outward(wall.s);
			const { h } = wall;
			const sill = Math.max(h.base + h.bottom, height(at[0] + nx * 0.3, at[1] + nz * 0.3));
			const door: Door = { yard, way, house: h, at, out: [nx, nz], sill };
			if (!straight(free, within(way), before(door))) continue;
			seen.add(yard.id);
			taken.add(at.join());
			return [door];
		}
		return [];
	});
}
