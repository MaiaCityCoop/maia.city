// The parts of a town wall: battlements, flank towers, and the ways one walks through its gates.
import type { HeightAt } from '../../../city/height';
import type { Clay, V2, V3 } from './clay';
import { arches } from './gothic';
import { type Opening, wall } from './openings';
import { box, cap, grow, moulding, prism } from './shapes';
import { DARK, skin, type Skin } from './skins';

const STONE = skin('ashlar', 0xaea38d);
const TILES = skin('tiles', 0x965f4a);
const FLAG = skin('ashlar', 0x8d877c);

/** A passage through a building, open to people: its two ends and how wide it is. */
export type Way = {
	from: V2;
	to: V2;
	wide: number;
	/** Metres its house is cut open beyond both ends, so that no sliver of wall is left. */
	over?: number;
};

/** Battlements along a ring: merlons with gaps as wide as themselves. */
export function merlons(c: Clay, ring: V2[], y: number, skin: Skin, open = false): void {
	const n = open ? ring.length - 1 : ring.length;
	for (let i = 0; i < n; i++)
		c.along(ring[i]!, ring[(i + 1) % ring.length]!, y, (w) => {
			const k = Math.max(Math.round(w / 1.7), 1);
			box(c, [w / 2, 0, -0.25], [w, 0.55, 0.5], skin);
			for (let j = 0; j < k; j++)
				box(c, [((j + 0.5) * w) / k, 0.55, -0.25], [(w / k) * 0.55, 0.85, 0.5], skin);
		});
}

/** An eight- or six-sided flank tower with a frieze, battlements and a low roof. */
export function flank(c: Clay, ring: V2[], top: number, skin: Skin): void {
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => {
			const slits = [0.36, 0.66].map(
				(t): Opening => ({ x: w / 2, y: top * t, w: 0.7, h: 1.7, head: 'low' })
			);
			wall(c, [0, -1.5, w, top], w > 3 ? slits : [], skin, { glass: DARK, deep: 0.5 });
			if (c.detail) arches(c, [0, w], top - 1.5, 1, 0.3, 0.9, skin);
		})
	);
	const wide = grow(ring, 0.32);
	moulding(
		c,
		ring,
		top - 0.5,
		[
			[0.3, 0],
			[0.32, 0.5]
		],
		skin
	);
	merlons(c, wide, top, skin);
	cap(c, wide, top + 0.05, STONE);
	prism(c, grow(ring, -0.5), top + 0.1, top + 3.4, TILES, { taper: 0 });
}

/** Paving inside an archway: the map has no ground under a building. */
export function paving(c: Clay, ground: HeightAt, a: V2, b: V2, wide: number): void {
	const n = Math.max(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6), 1);
	const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [nx, nz] = [(-(b[1] - a[1]) / l) * (wide / 2), ((b[0] - a[0]) / l) * (wide / 2)];
	const at = (t: number, s: number): V3 => {
		const [x, z] = [a[0] + (b[0] - a[0]) * t + nx * s, a[1] + (b[1] - a[1]) * t + nz * s];
		return [x, ground(x, z) + 0.04, z];
	};
	for (let i = 0; i < n; i++)
		c.flat([at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, -1), at(i / n, -1)], FLAG);
}

/** A point of a wall's frame, laid on the map: x along a to b, z out of it. */
export const onMap = ([a, b]: [V2, V2], x: number, z: number): V2 => {
	const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
	return [a[0] + x * ux - z * uz, a[1] + x * uz + z * ux];
};
