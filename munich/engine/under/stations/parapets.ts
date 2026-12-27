// What keeps people from falling: walls as high as a hip round every opening in a floor, with a
// steel rail on them. The stairs come up at the fourth side.
import { type BufferGeometry, CylinderGeometry, type Material, Mesh } from 'three';
import type { RoomKit, V2, V3 } from '../../rooms/contract';
import { joined, Sheet } from '../../rooms/shapes';
import type { Built } from './plain';
import type { Well } from '../plan';
import { wellFrame } from './shape';

const [HIGH, THICK] = [0.98, 0.12];

/** A box along a line on the plan, `aside` metres to its left. */
export function beam(sheet: Sheet, a: V2, b: V2, [y0, y1]: V2, thick: number): void {
	const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
	const at = (s: number, left: number, y: number): V3 => [
		a[0] + ux * s + uz * left,
		y,
		a[1] + uz * s - ux * left
	];
	const face = (p: V3, q: V3, r: V3, t: V3, w: number, h: number) =>
		sheet.face(
			[p, q, r, t],
			[
				[0, 0],
				[w, 0],
				[w, h],
				[0, h]
			]
		);
	const h = y1 - y0;
	// Right side, left side, top, and both ends.
	face(at(0, 0, y0), at(long, 0, y0), at(long, 0, y1), at(0, 0, y1), long, h);
	face(at(long, thick, y0), at(0, thick, y0), at(0, thick, y1), at(long, thick, y1), long, h);
	face(at(0, 0, y1), at(long, 0, y1), at(long, thick, y1), at(0, thick, y1), long, thick);
	face(at(0, thick, y0), at(0, 0, y0), at(0, 0, y1), at(0, thick, y1), thick, h);
	face(at(long, 0, y0), at(long, thick, y0), at(long, thick, y1), at(long, 0, y1), thick, h);
}

/** A round bar from place to place. */
export const pipe = (from: V3, to: V3, r: number): BufferGeometry => {
	const way: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
	const g = new CylinderGeometry(r, r, Math.hypot(...way), 10, 1);
	g.rotateX(Math.atan2(Math.hypot(way[0], way[2]), way[1]));
	g.rotateY(Math.atan2(way[0], way[2]));
	return g.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
};

/** Round the holes through which stairs come up from below. */
export function parapets(kit: RoomKit, { wells, turn, floor }: Built, panels: Material): void {
	const wall = new Sheet();
	const steel: BufferGeometry[] = [];
	// Two openings side by side are one: no wall stands between them.
	const open = (own: Well, a: V2, b: V2) =>
		wells.down.some((o) => {
			if (o === own) return false;
			const { at, up, run } = wellFrame(o, turn, floor.y);
			const [x, z] = at(0, 0);
			return [0.1, 0.5, 0.9].some((t) => {
				const [px, pz] = [a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - z];
				const along = px * up[0] + pz * up[1];
				const aside = Math.abs(pz * up[0] - px * up[1]);
				return along > o.hole - 0.2 && along < run + 0.1 && aside < o.wide / 2 + 0.2;
			});
		});
	for (const w of wells.down) {
		const { at, run } = wellFrame(w, turn, floor.y);
		const half = w.wide / 2;
		const [far, near] = [w.hole, run - 0.15];
		if (near - far < 0.6) continue;
		// Each with the opening on its right, so that the wall's thickness stands outside of it.
		for (const [a, b] of [
			[at(near, half), at(far, half)],
			[at(far, half), at(far, -half)],
			[at(far, -half), at(near, -half)]
		] as const) {
			if (open(w, a, b)) continue;
			beam(wall, a, b, [0, HIGH], THICK);
			steel.push(pipe([a[0], HIGH + 0.07, a[1]], [b[0], HIGH + 0.07, b[1]], 0.021));
		}
	}
	if (!steel.length) return;
	kit.add(new Mesh(wall.geometry(), panels));
	kit.add(
		new Mesh(joined(steel), kit.surface({ colour: [0.6, 0.6, 0.59], rough: 0.28, metal: 1 })),
		{
			bakes: false
		}
	);
}
