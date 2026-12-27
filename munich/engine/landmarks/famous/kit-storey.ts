// One storey of a long front, cheap enough for a palace with three hundred windows: the wall is
// laid in strips around its holes, and the bars of a window are the picture on its glass.
import type { Clay, V2, V3 } from '../kit/clay';
import { lamplit, type Opening } from '../kit/openings';
import { box } from '../kit/shapes';
import { dim, PANES, type Skin } from '../kit/skins';
import { casement } from './kit-cloth';

export type Storey = {
	/** The windows of one storey: all with one sill, one height and one kind of head. */
	x: readonly number[];
	y: number;
	w: number;
	h: number;
	head?: 'flat' | 'round' | 'low';
	/** How deep the glass sits, what it is, and the frame around the hole. */
	deep?: number;
	glass?: Skin;
	frame?: Skin;
	/** Width of the raised frame: 0 leaves it out. */
	rim?: number;
	sill?: boolean;
	/** The skyline's wall is laid elsewhere, and here are only its windows. */
	bare?: boolean;
	/** One great pane without any bars: whoever asks for it sets the bars himself. */
	clear?: boolean;
	/** Slim casements of this wood before clear glass, with cloth behind some, instead of the picture. */
	wood?: Skin;
};

/** The edge of a hole from its left foot, its arch in a few pieces: enough for a window. */
function edgeOf({ x, y, w, h, head }: Opening, by = 0): V2[] {
	const [half, top] = [w / 2 + by, y + h + by];
	const foot: V2[] = [
		[x - half, y],
		[x + half, y]
	];
	if (head === 'flat') return [...foot, [x + half, top], [x - half, top]];
	const rise = half * (head === 'low' ? 0.45 : 1);
	const n = w > 2.4 ? 10 : 6;
	const arc = Array.from({ length: n + 1 }, (_, i): V2 => {
		const a = (i / n) * Math.PI;
		return [x + Math.cos(a) * half, top - rise + Math.sin(a) * rise];
	});
	return [...foot, ...arc];
}

/** The two corners of stone that make a square hole round. */
function spandrels(c: Clay, o: Opening, skin: Skin): void {
	const arc = edgeOf(o).slice(2);
	const top = o.y + o.h;
	const mid = Math.floor(arc.length / 2);
	const fan = (corner: V2, points: V2[]) => {
		for (let i = 0; i + 1 < points.length; i++) {
			const [a, b] = [points[i]!, points[i + 1]!];
			c.flat(
				[corner, a, b].map(([x, y]): V3 => [x, y, 0]),
				skin,
				{ normals: [corner, a, b].map((): V3 => [0, 0, 1]) }
			);
		}
	};
	fan([o.x + o.w / 2, top], arc.slice(0, mid + 1).reverse());
	fan([o.x - o.w / 2, top], arc.slice(mid).reverse());
}

/**
 * Glass whose picture reaches from edge to edge, so that its bars sit where a carpenter puts them.
 * A window for a hall has several such lights beside and over each other.
 */
function glazing(c: Clay, o: Opening, z: number, glass: Skin, clear = false): void {
	const ring = edgeOf(o);
	const [across, up] = [Math.ceil(o.w / 2.6), Math.ceil(o.h / 3.9)];
	const picture = ([x, y]: V2): V2 => {
		const [u, v] = [(x - o.x) / o.w + 0.5, (y - o.y) / o.h];
		// Inside one pane of the picture there is only glass.
		return clear ? [0.24 + u * 0.2, 0.4 + v * 0.24] : [u * across, v * up];
	};
	c.flat(
		ring.map(([x, y]): V3 => [x, y, z]),
		lamplit(c, glass, o),
		{ uv: ring.map(picture) }
	);
}

/** The stone around a hole: the raised frame, and the sides going in to the glass. */
function casing(c: Clay, o: Opening, rim: number, deep: number, skin: Skin): void {
	const [ring, wide] = [edgeOf(o), edgeOf(o, rim)];
	const proud = rim ? PROUD : 0;
	const quad = (a: V2, b: V2, p: V2, q: V2, y: number, z: number, shade?: number[]) =>
		c.flat(
			[
				[a[0], a[1], y],
				[b[0], b[1], y],
				[q[0], q[1], z],
				[p[0], p[1], z]
			],
			skin,
			{ shade }
		);
	ring.forEach((a, i) => {
		const j = (i + 1) % ring.length;
		const [b, p, q] = [ring[j]!, wide[i]!, wide[j]!];
		quad(a, b, a, b, i ? proud : 0, -deep, [0.95, 0.95, 0.6, 0.6]);
		if (!rim || !i) return;
		quad(p, q, a, b, proud, proud);
		if (rim > 0.28) quad(p, q, p, q, 0, proud);
	});
}
const PROUD = 0.13;

/** A strip of wall from (x0,y0) to (x1,y1) with one row of windows in it. */
export function storey(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	s: Storey,
	skin: Skin
): void {
	const { y, w, h, head = 'flat', glass = PANES, rim = 0.24, frame = skin, deep = 0.42 } = s;
	const quad = (a: number, b: number, p: number, q: number) =>
		p - a > 0.01 &&
		q - b > 0.01 &&
		c.flat(
			[
				[a, b, 0],
				[p, b, 0],
				[p, q, 0],
				[a, q, 0]
			],
			skin
		);
	const holes = s.x.map((x): Opening => ({ x, y, w, h, head }));
	if (!c.detail) {
		if (!s.bare) quad(x0, y0, x1, y1);
		for (const o of holes) glazing(c, { ...o, head: 'flat' }, 0.06, dim(glass, 0.8), s.clear);
		return;
	}
	quad(x0, y0, x1, y);
	quad(x0, y + h, x1, y1);
	// The piers reach a finger into the strips, so no light comes through the seams.
	const ends = [x0, ...holes.flatMap((o) => [o.x - w / 2, o.x + w / 2]), x1];
	for (let i = 0; i < ends.length; i += 2) quad(ends[i]!, y - 0.01, ends[i + 1]!, y + h + 0.01);
	for (const o of holes) {
		if (head !== 'flat') spandrels(c, o, skin);
		casing(c, o, rim, deep, frame);
		if (s.wood) casement(c, o, edgeOf(o), -deep, s.wood);
		else glazing(c, o, -deep, glass, s.clear);
		if (s.sill) box(c, [o.x, y - 0.22, 0.16], [w + rim * 2 + 0.3, 0.22, 0.32], frame, 'n e w');
	}
}

/** Balusters that are seen from a street below: three-sided, two to a metre. */
export function rail(c: Clay, length: number, y: number, h: number, skin: Skin): void {
	const deep = h * 0.3;
	if (!c.detail) {
		c.flat(
			[
				[0, y, 0],
				[length, y, 0],
				[length, y + h, 0],
				[0, y + h, 0]
			],
			skin
		);
		return;
	}
	box(c, [length / 2, y, -deep / 2], [length, h * 0.2, deep], skin);
	box(c, [length / 2, y + h * 0.82, -deep / 2], [length, h * 0.18, deep * 1.2], skin, 'none');
	const n = Math.max(Math.round(length / (h * 0.72)), 1);
	const [r0, r1, r2] = [h * 0.07, h * 0.13, h * 0.055];
	const at = (x: number, r: number, k: number, t: number): V3 => {
		const a = ((k * 2 + 1) * Math.PI) / 3;
		return [x + Math.sin(a) * r, y + h * t, -deep / 2 + Math.cos(a) * r];
	};
	for (let i = 0; i < n; i++) {
		const x = ((i + 0.5) * length) / n;
		for (let k = 0; k < 3; k++)
			for (const [a, b, s, t] of [
				[r0, r1, 0.2, 0.38],
				[r1, r2, 0.38, 0.82]
			] as const)
				c.flat([at(x, a, k, s), at(x, a, k + 1, s), at(x, b, k + 1, t), at(x, b, k, t)], skin);
	}
}

/** An archway through the house: metres along the wall, its width, height and how far it is lined. */
export type Gate = { x: number; w: number; h: number; deep?: number };

/** A piece of wall from a to b with a gateway one walks through. */
export function archway(
	c: Clay,
	[a, b]: readonly [number, number],
	[bed, top]: readonly [number, number],
	{ x, w, h, deep = 1.2 }: Gate,
	skin: Skin
): void {
	if (!c.detail) {
		// The skyline needs no gateway, but the ground under it does.
		box(c, [(a + b) / 2, h, 0], [b - a, top - h, 0], skin, 'n e w up down');
		return;
	}
	for (const [p, q] of [
		[a, x - w / 2],
		[x + w / 2, b]
	] as const)
		box(c, [(p + q) / 2, bed, -deep / 2], [q - p, top - bed, deep], skin, 'n up down');
	box(c, [x, h, -deep / 2], [w, top - h, deep], skin, 'n up e w');
	box(c, [x, h, 0.1], [w + 1, 0.4, 0.2], skin, 'n');
}
