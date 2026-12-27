// A wall of the yard in its own measure, for whatever is hung on it, and the places of it that ivy
// and cables leave free: windows with their shutters, doors, cellar windows, gateways.
import { columnAt, holesOf, shutterOf } from '../../facades/rhythm';
import type { V3 } from '../../lake/seehaus/mould';
import { backDoorAt } from '../life/doors';
import type { Wall } from './region';
import type { Site } from './site';

/** Points of one wall: metres along its front, over the house's floor, out from it. */
export type At = (u: number, y: number, out: number) => V3;
export const onWall = ({ s, h, n, t, from }: Wall): At => {
	const base = h.base + h.bottom;
	return (u, y, out) => [
		s.ax + t[0] * (u - from) + n[0] * out,
		base + y,
		s.az + t[1] * (u - from) + n[1] * out
	];
};
export const turnOf = (w: Wall) => Math.atan2(w.n[0], w.n[1]);

/** Metres the ground at a place of the wall lies over the floor its windows count from. */
export const sunk = (s: Pick<Site, 'height'>, w: Wall, u: number) => {
	const [x, , z] = onWall(w)(u, 0, 0.3);
	return s.height(x, z) - w.h.base - w.h.bottom;
};
/** Whether a part of the front is wall, not a gateway. */
export const clear = (w: Wall, a: number, b: number) =>
	!w.open.some(([p, q]) => a - w.from < q && b - w.from > p);

/** Something in a wall that stays free: its middle and half its size. */
export type Gap = { u: number; y: number; hx: number; hy: number };
/** Metres of moulded frame round a window. */
const FRAME = 0.17;

/** The windows of the ground floor, without their frames. */
export function lowWindows({ f }: Wall): Gap[] {
	const { grid } = f;
	return Array.from({ length: grid.first < 1 ? grid.columns : 0 }, (_, c) => {
		const { u, hx } = columnAt(grid, c);
		const lift = f.foot.find((p) => u < p.to)?.lift ?? 0;
		return { u, y: lift + grid.sill + grid.window[1], hx, hy: grid.window[1] };
	});
}

/** Everything in a wall that nobody lets ivy grow over. */
export function gapsOf(s: Pick<Site, 'height'>, w: Wall): Gap[] {
	const { grid } = w.f;
	const out: Gap[] = [...holesOf(grid)].map(({ u, y, hx, hy }) => ({
		...{ u, y },
		...{ hx: hx + 2 * shutterOf(grid, hx) + FRAME, hy: hy + FRAME }
	}));
	for (const { u, y, hx, hy } of lowWindows(w)) {
		// Where a front looks to a street as well, one of them is the house's door, and is wider.
		const door = w.f.facing === 'yard' ? 0 : 0.35;
		const down = door ? grid.sill / 2 : 0;
		const half = hy + down + FRAME + 0.1;
		out.push({ u, y: y - down + 0.1, hx: hx + FRAME + door, hy: half });
		// The cellar's window under it.
		out.push({ u, y: sunk(s, w, u) + 0.3, hx: 0.5, hy: 0.32 });
	}
	const door = backDoorAt(w.h, w.f, w.s, w.from, w.open);
	// Its lamp hangs over it, the bells beside it.
	if (door !== null)
		out.push({ u: door + 0.1, y: Math.max(sunk(s, w, door), 0) + 1.4, hx: 0.9, hy: 1.5 });
	for (const [a, b] of w.open)
		out.push({ u: w.from + (a + b) / 2, y: 2, hx: (b - a) / 2 + 0.3, hy: 3.4 });
	return out;
}
/**
 * Whether a place on a wall is before a window of another one: in a corner, or where a wing comes
 * out between two windows.
 */
export function beforeOthers(s: Pick<Site, 'r'>, w: Wall): (u: number, y: number) => boolean {
	const at = onWall(w);
	const ends = [w.from, w.from + w.s.length].map((u) => at(u, 0, 0));
	const others = s.r.walls.flatMap((o) => {
		if (o === w || o.n[0] * w.n[0] + o.n[1] * w.n[1] > 0.95) return [];
		const [far, along] = [0, 1].map((k) =>
			ends.map(([x, , z]) => {
				const way = k ? o.t : o.n;
				return (x - o.s.ax) * way[0] + (z - o.s.az) * way[1];
			})
		) as [number[], number[]];
		// It has to come near the other's face somewhere before it.
		if (Math.min(...far) > 1 || Math.max(...far) < -1) return [];
		if (Math.min(...along) > o.s.length + 1 || Math.max(...along) < -1) return [];
		const from = o.h.base + o.h.bottom;
		const holes = [...holesOf(o.f.grid)].map((q) => ({ ...q, u: q.u - o.from }));
		return [{ o, from, holes: holes.filter(({ u }) => u > 0 && u < o.s.length) }];
	});
	const inside = ([x, y, z]: V3) =>
		others.some(({ o, from, holes }) => {
			const [dx, dz] = [x - o.s.ax, z - o.s.az];
			const out = dx * o.n[0] + dz * o.n[1];
			if (out < -0.15 || out > 0.65) return false;
			const u = dx * o.t[0] + dz * o.t[1];
			return holes.some((q) => Math.abs(u - q.u) < q.hx && Math.abs(y - from - q.y) < q.hy);
		});
	return (u, y) => others.length > 0 && [0.05, 0.2, 0.4].some((out) => inside(at(u, y, out)));
}
/** Whether something of this half size would hang over one of them. */
export const covers = (gaps: readonly Gap[], u: number, y: number, size: number) =>
	gaps.some((o) => Math.abs(u - o.u) < o.hx + size && Math.abs(y - o.y) < o.hy + size);
