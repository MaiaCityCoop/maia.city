// Where the yard's people walk and stand, marked on the yard's own map before it is furnished, so
// that no bin and no table ever stands in their way: from every gateway to the back door, the
// place beside it where neighbours talk, and the round the children run.
import type { Pt } from '../../../city/geo';
import { CELL, cellAt, isOpen, type Region, type Wall } from '../court/region';
import { chance, type WayIn } from '../plan';
import { backDoorAt, before, suits, within } from './doors';
import { playsIn, roundOf } from './folk';

/** The best doors of a yard that get a way of their own, and half its breadth. */
const [DOORS, HALF] = [2, 0.75] as const;

function mark(r: Region, [x, z]: Pt, wide: number): void {
	for (let i = -wide; i <= wide; i += CELL)
		for (let j = -wide; j <= wide; j += CELL) {
			const k = cellAt(r, x + i, z + j);
			if (k >= 0 && r.far[k]! > 0) r.path[k] = 1;
		}
}

function line(r: Region, a: Pt, b: Pt): void {
	const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / CELL);
	const at = (k: number): Pt => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
	const all = Array.from({ length: n + 1 }, (_, k) => at(k));
	if (all.every(([x, z]) => isOpen(r, x, z))) for (const p of all) mark(r, p, HALF);
}

/** A wall's own door, one metre and a half before it. */
function doorOf({ h, f, s, n, t, from, open }: Wall): { at: Pt; out: Pt } | null {
	const u = backDoorAt(h, f, s, from, open);
	return u === null
		? null
		: { at: [s.ax + t[0] * (u - from), s.az + t[1] * (u - from)], out: [n[0], n[1]] };
}

export function tread(r: Region): void {
	const wall = (w: Wall) => ({ ...w, x: (w.s.ax + w.s.bx) / 2, z: (w.s.az + w.s.bz) / 2 });
	const doors = r.walls.flatMap((w) => {
		const door = w.s.facing === 'yard' ? doorOf(w) : null;
		return door ? [{ ...door, wall: wall(w) }] : [];
	});
	for (const door of doors) mark(r, before(door, 1), HALF);
	const near = (way: WayIn) =>
		doors
			.map((door) => ({ door, good: suits(door.wall, way) }))
			.filter(({ good }) => good > 0)
			.sort((a, b) => b.good - a.good)
			.slice(0, DOORS);
	for (const { way, inside } of r.mouths) {
		if (!inside) continue;
		for (const { door } of near(way)) {
			line(r, within(way), before(door));
			const along = chance(way, 61) < 0.5 ? 2.4 : -2.4;
			const [x, z] = before(door, 1.4);
			mark(r, [x - door.out[1] * along, z + door.out[0] * along], 1);
		}
		if (playsIn(r.yard, way)) for (const p of roundOf(r.yard, way)) mark(r, p, HALF);
	}
}
