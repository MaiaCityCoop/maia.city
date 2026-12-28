// The ground floor follows the pavement. A front on a slope is cut into pieces that each stand on a
// level of their own, so doors and shops lie where one walks and the plinth grows downhill; where a
// way leads into a yard, a piece of bare wall holds its gateway. The floors above stay level.
import type { HeightAt } from '../../city/height';
import { edgeOf, type Opening, openingIn, rimOf } from '../yards/gate/opening';
import { ceilingAt, type WayIn } from '../yards/plan';
import { dice } from './dice';
import type { House } from './houses';
import type { Front } from './layout';
import { columnAt, floorAt } from './rhythm';

/** What a house knows of the land around it and of the ways through it. */
export type Land = {
	height: HeightAt;
	ways: readonly WayIn[];
	/** The ground as it is drawn under a way; without it the land itself. */
	under?: (way: WayIn) => HeightAt;
};
export type Piece = {
	/** Metres along the front. */
	from: number;
	to: number;
	/** Its floor over the one the house counts from, and where the piece ends above. */
	lift: number;
	top: number;
	role: 'shops' | 'plain' | 'bare';
	/** Its number in the row, so that two rows of shops do not start with the same one. */
	n: number;
	/** Whether the house's own door between its shops stands in it. */
	door: boolean;
	/** Of a gateway that reaches into the floor above: what it takes there, in metres along, and the
	 * height that floor starts at. */
	over?: { from: number; to: number; above: number };
};
export type Hole = Opening & { from: number; to: number };

/** Below this many metres nobody sees that a floor lies in the pavement: least where doors and
 * shops are, more in a yard, most on a wall without windows. Every split wall costs a face. */
const CARE = 0.2;
const careOf = ({ facing, grid }: Bare): number =>
	facing === 'yard' ? (grid.columns ? 0.45 : 0.8) : grid.columns || grid.shops ? CARE : 0.8;
/** Most that the pavement may rise along one row of shops, or under one row of windows. */
const STEP = { shops: 0.45, plain: 1.1 } as const;
/** No shop is narrower. */
const SHOP = 4.6;
/** Wall between a gateway and the next window or shop. */
const PIER = 0.42;
/** What a window's sill and the frame round a gateway leave between each other. */
const APART = 0.14;

/** All openings for ways along a front, in metres from its start. */
export function openingsOf(h: House, stretches: Front['stretches']): Hole[] {
	const ways = h.land?.ways;
	if (!ways?.length) return [];
	let from = 0;
	return stretches.flatMap((s) => {
		const start = from;
		from += s.length;
		return ways.flatMap((way) => {
			const o = openingIn(way, s);
			return o ? [{ ...o, from: o.from + start, to: o.to + start }] : [];
		});
	});
}

/** The pavement's height before a front, over the floor the house counts from. */
export function pavementAt(h: House, stretches: Front['stretches'], u: number): number {
	let from = 0;
	const s = stretches.find((it) => (from += it.length) >= u) ?? stretches.at(-1)!;
	const k = Math.min(Math.max((u - from + s.length) / s.length, 0), 1);
	const [nx, nz] = [(s.bz - s.az) / s.length, -(s.bx - s.ax) / s.length];
	const [x, z] = [s.ax + (s.bx - s.ax) * k + nx * 0.3, s.az + (s.bz - s.az) * k + nz * 0.3];
	return h.land!.height(x, z) - h.base - h.bottom;
}

/** The highest pavement between two places of a front. */
function highest(h: House, stretches: Front['stretches'], from: number, to: number): number {
	const n = Math.max(Math.ceil((to - from) / 2.5), 1);
	let most = -Infinity;
	for (let i = 0; i <= n; i++)
		most = Math.max(most, pavementAt(h, stretches, from + ((to - from) * i) / n));
	return most;
}
const lowest = (h: House, f: Front['stretches'], a: number, b: number) =>
	Math.min(pavementAt(h, f, a), pavementAt(h, f, (a + b) / 2), pavementAt(h, f, b));

/** How much of a front's height the slope takes: its ground floor stays high enough at the top. */
export function liftOf(h: House, stretches: Front['stretches'], length: number): number {
	if (!h.land || h.bottom > 0.5) return 0;
	const most = highest(h, stretches, 0, length) - 0.7;
	return Math.min(Math.max(most, 0), Math.max(h.eaves - h.bottom - 3.2, 0));
}

type Bare = Omit<Front, 'foot'>;
/** A ground floor worked out before, for whoever has no map of heights (stream/houses/data.ts): what
 * the slope takes, and its pieces unless it is one level whole. */
export type Footing = { lift: number; foot(front: Bare): Piece[] | undefined };

export const whole = ({ length, grid }: Bare): Piece => ({
	...{ from: 0, to: length, lift: 0, top: grid.ground, n: 0, door: true },
	role: grid.shops ? 'shops' : 'plain'
});

/** The wall that a gateway takes: whole windows left and right of it, and floors above it. */
function zoneOf(h: House, f: Bare, holes: Hole[]): Piece {
	const { grid } = f;
	const floor = h.base + h.bottom;
	let from = Math.min(...holes.map((o) => o.from)) - PIER;
	let to = Math.max(...holes.map((o) => o.to)) + PIER;
	/** To the frame's upper edge, which is wide on the street and narrow in the yard. */
	const crown =
		Math.max(
			...holes.map(
				({ way, at }) => ceilingAt(way, 0) + rimOf(h.style, way, at > way.length / 2 ? 1 : 0)
			)
		) - floor;
	const over = { from: from + PIER, to: to - PIER, above: grid.ground };
	let top = grid.ground;
	if (crown > top) {
		let k = 1;
		while (k <= grid.storeys && crown > floorAt(grid, k) + grid.sill - APART) k++;
		top = Math.min(k > 1 ? Math.max(floorAt(grid, k), crown) : crown, h.eaves - h.bottom);
	}
	if (!grid.shops || top > grid.ground)
		for (let c = 0; c < grid.columns; c++) {
			const { u, hx } = columnAt(grid, c);
			const [a, b] = [grid.margin + c * grid.bay, grid.margin + (c + 1) * grid.bay];
			if (u + hx + 0.2 > from + PIER && u - hx - 0.2 < to - PIER) {
				[from, to] = [Math.min(from, a), Math.max(to, b)];
				[over.from, over.to] = [Math.min(over.from, a), Math.max(over.to, b)];
			}
		}
	const lift = Math.min(...holes.map(({ way }) => Math.min(way.low, way.far))) - floor;
	return {
		...{ from: Math.max(from, 0), to: Math.min(to, f.length), role: 'bare' as const },
		...{ lift: Math.max(lift, 0), top, n: 0, door: false },
		over: top > grid.ground ? over : undefined
	};
}

/** A stretch without gateways, cut where the pavement has risen too far. */
function steps(h: House, f: Bare, from: number, to: number): Piece[] {
	const { grid, stretches } = f;
	const [low, high] = [lowest(h, stretches, from, to), highest(h, stretches, from, to)];
	const role = grid.shops ? 'shops' : 'plain';
	const piece = (a: number, b: number): Piece => {
		const most = highest(h, stretches, a, b);
		const middle = pavementAt(h, stretches, (a + b) / 2);
		// A shop's door is as likely at one end as at the other: its floor lies near the middle.
		const level = Math.min(most - 0.05, role === 'shops' ? middle + 0.18 : most);
		const lift = most > CARE ? Math.min(level, grid.ground - 2) : 0;
		return { from: a, to: b, lift: Math.max(lift, 0), top: grid.ground, role, n: 0, door: false };
	};
	if (high < careOf(f) && role === 'plain') return [{ ...piece(from, to), lift: 0 }];
	const wanted = Math.ceil((high - low) / STEP[role]);
	if (role === 'shops') {
		const most = Math.max(Math.floor((to - from) / SHOP), 1);
		let n = Math.max(Math.min(wanted, most), 1);
		const at = (i: number) => from + ((to - from) * i) / n;
		// A long street falls faster in one place than in another: cut on until every piece is level.
		const uneven = () =>
			Array.from({ length: n }, (_, i) => [at(i), at(i + 1)] as const).some(
				([a, b]) => highest(h, stretches, a, b) - lowest(h, stretches, a, b) > STEP.shops
			);
		while (n < most && uneven()) n++;
		return Array.from({ length: n }, (_, i) => piece(at(i), at(i + 1)));
	}
	// Windows are never cut: these pieces end between two bays, and the door has a bay of its own.
	const { bay, columns, margin } = grid;
	const inside = (u: number) => u > from + 0.05 && u < to - 0.05;
	const cuts = new Set<number>();
	const n = Math.max(Math.min(wanted, columns), 1);
	for (let i = 1; i < n; i++) cuts.add(margin + Math.round((columns * i) / n) * bay);
	const entry = Math.floor(dice(Math.floor(h.seed * 255), 1, 5)[0] * columns);
	if (columns && f.facing !== 'yard') for (const k of [0, 1]) cuts.add(margin + (entry + k) * bay);
	const all = [from, ...[...cuts].filter(inside).sort((a, b) => a - b), to];
	// Bays on nearly the same level stay one wall.
	const out: Piece[] = [];
	for (const p of all.slice(1).map((b, i) => piece(all[i]!, b))) {
		const last = out.at(-1);
		if (last && Math.abs(last.lift - p.lift) < 0.14) last.to = p.to;
		else out.push(p);
	}
	return out;
}

/** The bare wall round a gateway has neither door nor window: its plinth and its courses of stone
 * run on from whichever piece beside it lies nearest to its own floor. */
function level(row: Piece[]): void {
	row.forEach((p, i) => {
		if (p.role !== 'bare') return;
		const beside = [row[i - 1], row[i + 1]].flatMap((it) =>
			it && it.role !== 'bare' ? it.lift : []
		);
		beside.sort((a, b) => Math.abs(a - p.lift) - Math.abs(b - p.lift));
		p.lift = beside[0] ?? p.lift;
	});
}

/** The pieces of a front's ground floor, from its start to its end. */
export function footOf(h: House, f: Bare): Piece[] {
	if (!h.land || h.bottom > 0.5 || f.facing === 'joined') return [whole(f)];
	const holes = openingsOf(h, f.stretches);
	if (!holes.length && highest(h, f.stretches, 0, f.length) < careOf(f)) return [whole(f)];
	const out: Piece[] = [];
	let from = 0;
	// Two gateways side by side share their wall.
	const zones: Piece[] = [];
	for (const o of holes.sort((a, b) => a.from - b.from)) {
		const own = zoneOf(h, f, [o]);
		const last = zones.at(-1);
		if (last && own.from < last.to + 1) {
			last.to = Math.max(last.to, own.to);
			last.top = Math.max(last.top, own.top);
			last.lift = Math.min(last.lift, own.lift);
			if (last.over && own.over) {
				last.over.from = Math.min(last.over.from, own.over.from);
				last.over.to = Math.max(last.over.to, own.over.to);
			} else last.over ??= own.over;
		} else zones.push(own);
	}
	for (const zone of zones) {
		if (zone.from > from + 0.05) out.push(...steps(h, f, from, zone.from));
		out.push(zone);
		from = zone.to;
	}
	if (from < f.length - 0.05) out.push(...steps(h, f, from, f.length));
	if (!out.length) return [whole(f)];
	out[0]!.from = 0;
	out.at(-1)!.to = f.length;
	out.forEach((p, i) => (p.n = i));
	level(out);
	// Who lives above the shops comes in through the gateway, if there is one.
	if (f.grid.shops && !zones.length) {
		const first = dice(Math.floor(h.seed * 255), 1, 5)[1] < 0.5;
		out.at(first ? 0 : -1)!.door = true;
	}
	return out;
}

/** The piece of the ground floor at `u` metres along the front. */
export const pieceAt = (foot: readonly Piece[], u: number): Piece =>
	foot.find((p) => u < p.to) ?? foot.at(-1)!;

/** Whether a gateway has taken the place of something between two places and over some height. */
export const taken = (foot: readonly Piece[], from: number, to: number, low: number): boolean =>
	foot.some((p) => {
		if (p.role !== 'bare' || low >= p.top) return false;
		const own = p.over && low >= p.over.above ? p.over : p;
		return from < own.to && to > own.from;
	});

export { edgeOf };
