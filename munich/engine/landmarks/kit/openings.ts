// Walls with real holes in them. A window seen from the street is a recess with a jamb, bars and
// dark glass behind; from the skyline it is a hole of a few triangles filled with the same glass.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from './clay';
import { dim, LEAD, PANES, type Skin } from './skins';

export type Head = 'flat' | 'round' | 'point' | 'low';
/** An opening by the middle of its sill, its width and its whole height, arch included. */
export type Opening = { x: number; y: number; w: number; h: number; head: Head };

/** Its outline, counter-clockwise from the left foot. */
export function outline(o: Opening, detail: 0 | 1, by = 0): V2[] {
	const half = o.w / 2 + by;
	const foot: V2[] = [
		[o.x - half, o.y - by],
		[o.x + half, o.y - by]
	];
	const top = o.y + o.h + by;
	if (o.head === 'flat') return [...foot, [o.x + half, top], [o.x - half, top]];
	const n = detail ? Math.min(Math.max(Math.round(o.w * 4), 5), 14) : o.head === 'point' ? 2 : 3;
	if (o.head === 'point') {
		// Each side is a circle around the other springing: the equilateral arch of the Gothic.
		const spring = top - half * Math.sqrt(3);
		const arc = Array.from({ length: n + 1 }, (_, i): V2 => {
			const a = ((i / n) * Math.PI) / 3;
			return [Math.cos(a) * 2 * half - half, spring + Math.sin(a) * 2 * half];
		});
		const left = arc.slice(0, -1).reverse();
		return [
			...foot,
			...arc.map(([x, y]): V2 => [o.x + x, y]),
			...left.map(([x, y]): V2 => [o.x - x, y])
		];
	}
	const rise = half * (o.head === 'low' ? 0.45 : 1);
	const arc = Array.from({ length: n * 2 + 1 }, (_, i): V2 => {
		const a = (i / (n * 2)) * Math.PI;
		return [o.x + Math.cos(a) * half, top - rise + Math.sin(a) * rise];
	});
	return [...foot, ...arc];
}

const deep = ([x, y]: V2, z: number): V3 => [x, y, z];

/** A flat piece in the wall's plane with holes cut into it. */
export function sheet(
	c: Clay,
	edge: readonly V2[],
	holes: readonly V2[][],
	skin: Skin,
	z = 0
): void {
	const to = (ring: readonly V2[]) => ring.map(([x, y]) => new Vector2(x, y));
	const cuts = ShapeUtils.triangulateShape(to(edge), holes.map(to));
	c.flat(
		[...edge, ...holes.flat()].map((p) => deep(p, z)),
		skin,
		// Earcut turns its triangles the way the outline runs.
		{ normals: [...edge, ...holes.flat()].map((): V3 => [0, 0, 1]) },
		cuts
	);
}

/** The sides of a hole, going in from z0 to z1 and darker towards the back. */
export function jamb(
	c: Clay,
	ring: readonly V2[],
	z0: number,
	z1: number,
	skin: Skin,
	open = false
) {
	const n = ring.length;
	for (let i = open ? 1 : 0; i < n; i++) {
		const [a, b] = [ring[i]!, ring[(i + 1) % n]!];
		c.flat([deep(a, z0), deep(b, z0), deep(b, z1), deep(a, z1)], skin, {
			shade: [0.92, 0.92, 0.55, 0.55]
		});
	}
}

export type Glazing = {
	glass?: Skin;
	/** How deep the glass sits. */
	deep?: number;
	/** Upright lights the window is divided into, and heights (0..1) of its crossbars. */
	lights?: number;
	bars?: readonly number[];
	/** Tracery circles in the head of a Gothic window. */
	tracery?: boolean;
	frame?: Skin;
	/** Width of the bars. */
	bar?: number;
	/** A passage: no glass at all, open at the foot. */
	through?: boolean;
	/** Bars without a thickness of their own, for fronts that repeat a window many times. */
	thin?: boolean;
};

const inner = (o: Opening, x: number, y: number, w: number, h: number, head: Head): Opening => ({
	x: o.x + x,
	y,
	w,
	h,
	head
});

/** The holes in the bar work: one per light and bay, and circles in the head. */
function lightsOf(o: Opening, g: Glazing): V2[][] {
	const { lights = 1, bars = [], tracery = false, bar = 0.12 } = g;
	const wide = (o.w - bar * (lights + 1)) / lights;
	const arched = o.head !== 'flat';
	const rise = o.head === 'point' ? (o.w / 2) * Math.sqrt(3) : o.head === 'round' ? o.w / 2 : 0;
	const spring = o.y + o.h - (arched ? rise : 0);
	const levels = [o.y, ...bars.map((b) => o.y + (spring - o.y) * b), arched ? spring : o.y + o.h];
	const holes: V2[][] = [];
	for (let i = 0; i < lights; i++) {
		const x = -o.w / 2 + bar + wide / 2 + i * (wide + bar);
		for (let k = 0; k + 1 < levels.length; k++) {
			const last = k + 2 === levels.length;
			const [low, high] = [levels[k]! + (k ? bar : bar), levels[k + 1]!];
			const lift = last && arched && tracery ? wide * 0.35 : 0;
			const head = last && arched ? (tracery || lights > 1 ? o.head : 'flat') : 'flat';
			if (last && arched && lights === 1) {
				const b = bar;
				holes.push(outline({ ...o, y: low, w: o.w - 2 * b, h: o.y + o.h - b - low }, 1));
			} else holes.push(outline(inner(o, x, low, wide, high - low + lift, head as Head), 1));
		}
	}
	if (tracery && lights > 1) {
		const r = Math.min(o.w * 0.2, rise * 0.24);
		const ring = (cx: number, cy: number, q: number): V2[] =>
			Array.from({ length: 10 }, (_, i): V2 => {
				const a = (i / 10) * Math.PI * 2;
				return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
			});
		holes.push(ring(o.x, spring + rise * (lights > 2 ? 0.55 : 0.5), r));
	}
	return holes;
}

/** Somebody is still up behind some windows and not behind others: the same ones every night. */
export function lamplit(c: Clay, glass: Skin, o: Opening): Skin {
	const [x, y, z] = c.place([o.x, o.y, 0]);
	const v = Math.sin(
		Math.round(x * 2) * 12.9898 + Math.round(y) * 4.1414 + Math.round(z * 2) * 78.233
	);
	const at = Math.abs(v * 43758.5453) % 1;
	return dim(glass, at < 0.4 ? 0.05 : at < 0.75 ? 0.4 : 1);
}

/** Fills an opening: the jamb, the bars and the glass. */
export function glaze(c: Clay, o: Opening, wall: Skin, g: Glazing = {}): void {
	const { frame = wall, deep: back = 0.35, through = false } = g;
	const glazed = g.glass ?? LEAD;
	const glass =
		glazed.layer === LEAD.layer || glazed.layer === PANES.layer ? lamplit(c, glazed, o) : glazed;
	const ring = outline(o, c.detail);
	if (through) {
		jamb(c, ring, 0, -back, wall, true);
		return;
	}
	if (!c.detail) {
		c.flat(
			ring.map((p) => deep(p, 0)),
			glass,
			{ shade: ring.map(() => 0.8) }
		);
		return;
	}
	jamb(c, ring, 0, -back, wall);
	c.flat(
		ring.map((p) => deep(p, -back)),
		glass
	);
	if ((g.lights ?? 1) > 1 || g.bars) {
		const holes = lightsOf(o, g);
		const front = -back + 0.1;
		sheet(c, ring, holes, dim(frame, 0.92), front);
		if (!g.thin) for (const hole of holes) jamb(c, hole, front, -back, frame);
	}
}

/** A wall from (0,0) to (w,h) with its openings, looking along +z. */
export function wall(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	holes: readonly (Opening & { fill?: Glazing })[],
	skin: Skin,
	fill: Glazing = {}
): void {
	// A passage reaches the ground, so it is a notch in the wall's foot and not a hole in the wall.
	const open = holes.filter((o) => (o.fill ?? fill).through).sort((a, b) => a.x - b.x);
	const notches = open.flatMap((o): V2[] => {
		const [left, right, ...over] = outline({ ...o, y: y0, h: o.h + o.y - y0 }, c.detail);
		return [left!, ...over.reverse(), right!];
	});
	const edge: V2[] = [[x0, y0], ...notches, [x1, y0], [x1, y1], [x0, y1]];
	const glazed = holes.filter((o) => !open.includes(o));
	shaped(c, edge, glazed, skin, fill);
	for (const o of open) glaze(c, { ...o, y: y0, h: o.h + o.y - y0 }, skin, { ...fill, ...o.fill });
}

/** The same for a wall of any outline, such as a gable. */
export function shaped(
	c: Clay,
	edge: readonly V2[],
	holes: readonly (Opening & { fill?: Glazing })[],
	skin: Skin,
	fill: Glazing = {}
): void {
	sheet(
		c,
		edge,
		holes.map((o) => outline(o, c.detail)),
		skin
	);
	for (const o of holes) glaze(c, o, skin, { ...fill, ...o.fill });
}

/** A raised frame around an opening. */
export function surround(
	c: Clay,
	o: Opening,
	width: number,
	proud: number,
	skin: Skin,
	sill = true
): void {
	const inside = outline(o, c.detail);
	const outside = outline(o, c.detail, width);
	const n = inside.length;
	for (let i = sill ? 0 : 1; i < n; i++) {
		const j = (i + 1) % n;
		const [a, b, p, q] = [inside[i]!, inside[j]!, outside[i]!, outside[j]!];
		c.flat([deep(p, proud), deep(q, proud), deep(b, proud), deep(a, proud)], skin);
		if (!c.detail) continue;
		c.flat([deep(p, 0), deep(q, 0), deep(q, proud), deep(p, proud)], skin);
		c.flat([deep(a, proud), deep(b, proud), deep(b, 0), deep(a, 0)], skin);
	}
}
