// Walls with their rows of windows and the roofs over them, for houses told as rectangles. The
// corners come from the map; heights are the map's too where it has them, windows are by eye.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { row } from '../../landmarks/kit/classic';
import { type Glazing, type Opening, surround, wall } from '../../landmarks/kit/openings';
import {
	box,
	cap,
	cornice,
	gable,
	ledge,
	moulding,
	outward,
	polygon,
	rectangle
} from '../../landmarks/kit/shapes';
import { dim, type Skin, skin } from '../../landmarks/kit/skins';

/** Left, back, right, front: x0 < x1 and z0 < z1 in the house's own frame. */
export type Rect = readonly [x0: number, z0: number, x1: number, z1: number];
export const ringOf = ([x0, z0, x1, z1]: Rect): V2[] =>
	rectangle(x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2);
export const round = (x: number, z: number, r: number, sides = 20): V2[] =>
	polygon(sides, r, Math.PI / sides, x, z);

export type Face = {
	stone: Skin;
	/** One entry for every storey; none for a blind wall. */
	rows?: readonly Omit<Opening, 'x'>[];
	/** Metres from one window to the next. */
	every?: number;
	fill?: Glazing;
	/** Frames around the windows. */
	trim?: Skin;
	/** Sides without windows: of a rectangle 0 is the front, 1 the right, 2 the back, 3 the left. */
	blind?: readonly number[];
	/** Sides somebody else builds. */
	leave?: readonly number[];
};
export const FLAT_ROOF = skin('plain', 0x8f8f88);

/** Walls around a ring from y0 to y1. Real openings, so the light falls into the reveals. */
export function walls(
	c: Clay,
	ring: readonly V2[],
	[y0, y1]: readonly [number, number],
	{ stone, rows = [], every = 3.4, fill = {}, trim, blind = [], leave = [] }: Face
): void {
	const sides = outward(ring);
	sides.forEach((a, i) => {
		if (leave.includes(i)) return;
		c.along(a, sides[(i + 1) % sides.length]!, 0, (long) => {
			const widest = Math.max(0, ...rows.map((r) => r.w));
			const n =
				long < widest + 0.5 || blind.includes(i) ? 0 : Math.max(Math.round(long / every), 1);
			const holes = n ? rows.flatMap((r) => row(n, long, r)) : [];
			wall(c, [0, y0, long, y1], holes, stone, fill);
			if (!trim || !c.detail) return;
			// A frame on every window of a long front costs more than it shows; a sill does as well.
			for (const o of holes)
				if (o.head !== 'flat' && o.w > 1.2) surround(c, o, 0.2, 0.08, trim);
				else box(c, [o.x, o.y - 0.16, 0.07], [o.w + 0.36, 0.16, 0.14], trim, 'n');
		});
	});
}

export type Roof = { rise: number; skin: Skin; over?: number; hips?: number };
/** A pitched roof with its ridge along the longer side; `hips` of 0 leaves upright gables. */
export function pitched(c: Clay, [x0, z0, x1, z1]: Rect, y: number, roof: Roof, wallSkin: Skin) {
	const { rise, skin: tiles, over = 0.5 } = roof;
	const [w, d] = [x1 - x0, z1 - z0];
	const hip = roof.hips ?? Math.min(w, d) / 2;
	const how = { hips: [hip, hip] as [number, number], over, gables: wallSkin };
	if (w >= d) gable(c, [x0, z0, x1, z1], y, rise, tiles, how);
	else c.at(0, 0, 0, Math.PI / 2, () => gable(c, [z0, -x1, z1, -x0], y, rise, tiles, how));
}

/** A plain house: walls to `top`, a cornice, and a roof or a flat top with a low wall around it. */
export function house(c: Clay, rect: Rect, foot: number, top: number, face: Face, roof?: Roof) {
	const ring = ringOf(rect);
	const trim = face.trim ?? face.stone;
	walls(c, ring, [foot, top], face);
	moulding(c, ring, top - 0.7, cornice(0.45, 0.7), trim);
	if (roof) pitched(c, rect, top, roof, face.stone);
	else {
		// The low wall has a crown and an inner side too; the skyline sees the roof at its crown.
		const inside: V2[] = [
			[-0.25, 0.35],
			[-0.25, 0]
		];
		const low = [...ledge(0.12, 0.35), ...(c.detail ? inside : [])];
		cap(c, ring, top + (c.detail ? -0.05 : 0.3), FLAT_ROOF);
		moulding(c, ring, top - 0.05, low, trim);
	}
}

/** Rows of windows, one over the other: from the first sill up, `high` metres from floor to floor. */
export const storeys = (
	n: number,
	first: number,
	high: number,
	w: number,
	h: number,
	head: Opening['head'] = 'flat'
): Omit<Opening, 'x'>[] =>
	Array.from({ length: n }, (_, i) => ({ y: first + i * high, w, h, head }));

/** A stair around a ring, its steps going outwards and down. */
export function steps(c: Clay, ring: readonly V2[], top: number, n: number, stone: Skin): void {
	for (let i = 0; i < n; i++)
		moulding(
			c,
			ring,
			top - (i + 1) * 0.16,
			[
				[(i + 1) * 0.36, i === n - 1 ? -1.5 : 0],
				[(i + 1) * 0.36, 0.16],
				[i * 0.36, 0.16]
			],
			dim(stone, 1 - (i % 2) * 0.04)
		);
}

/** Closes a ring of any shape from above, notches and all. */
export function lid(c: Clay, ring: readonly V2[], y: number, skin: Skin): void {
	const flat = ring.map(([x, z]) => new Vector2(x, -z));
	const turned = ShapeUtils.isClockWise(flat);
	const points = (turned ? [...ring].reverse() : ring).map(([x, z]): V3 => [x, y, z]);
	const cuts = ShapeUtils.triangulateShape(turned ? flat.reverse() : flat, []);
	c.flat(points, skin, {}, cuts);
}
