// What the house fronts of Neuhauser Strasse share: windows with their white bars, straight runs of
// moulding, flat roofs over any outline, plain back walls, copper awnings and flower boxes.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from '../kit/clay';
import { pilaster } from '../kit/classic';
import { jamb, lamplit, type Opening, outline, sheet, surround } from '../kit/openings';
import { box, lidded, moulding } from '../kit/shapes';
import { dim, LEAD, PANES, type Skin, skin } from '../kit/skins';
import { blind, irons } from './kit-neuhauser-fit';

export type Sash = {
	/** How many pairs of casements stand side by side, and how many windows one above the other. */
	u?: number;
	v?: number;
	deep?: number;
	glass?: Skin;
	/** How many of a hundred such windows have a blind half down, each always the same. */
	blinds?: number;
	/** A sill of this stone under it. */
	sill?: Skin;
	/** No glass and no back: a way through, `deep` metres long. */
	through?: boolean;
};
export type Hole = Opening & { sash?: Sash };

/** The skyline's windows are laid onto the wall, not cut into it: half the triangles. */
const PROUD = 0.06;
/** The edge of a hole; the skyline draws an arch with four corners, enough to tell it from a lintel. */
function edgeOf(c: Clay, o: Opening): V2[] {
	if (c.detail || o.head !== 'round') return outline(o, c.detail);
	const [r, top] = [o.w / 2, o.y + o.h];
	return [
		[o.x - r, o.y],
		[o.x + r, o.y],
		[o.x + r, top - r],
		[o.x + r * 0.52, top - r * 0.1],
		[o.x - r * 0.52, top - r * 0.1],
		[o.x - r, top - r]
	];
}

/** The reveal and the glass of a hole; the bars are in the picture, laid corner to corner. */
export function sash(c: Clay, o: Opening, wall: Skin, how: Sash = {}): void {
	const { deep = 0.3, sill, blinds = 0, through = false } = how;
	const { u = 1, v = 1 } = how;
	let { glass = PANES } = how;
	// From afar the lead and its small panes run together to a dark grey: neither blue nor black.
	if (!c.detail && glass.layer === LEAD.layer) glass = dim(glass, 1.7);
	const ring = edgeOf(c, o);
	if (through) {
		jamb(c, ring, 0, -deep, wall, true);
		return;
	}
	const back = c.detail ? -deep : PROUD;
	if (c.detail) jamb(c, ring, 0, -deep, wall);
	c.flat(
		ring.map(([x, y]): V3 => [x, y, back]),
		glass.layer === LEAD.layer || glass.layer === PANES.layer ? lamplit(c, glass, o) : glass,
		{
			uv: ring.map(([x, y]): V2 => {
				// Leaded glass keeps its true scale; a window of casements is one picture.
				if (glass.layer === LEAD.layer) return [x / glass.span, y / glass.span];
				return [((x - o.x) / o.w + 0.5) * u, ((y - o.y) / o.h) * v];
			}),
			shade: ring.map(() => (c.detail ? 1 : 0.8))
		}
	);
	if (blinds && c.detail) blind(c, o, deep, blinds);
	if (glass.layer === LEAD.layer && c.detail && o.w > 1.3) irons(c, o, deep);
	if (sill && c.detail) box(c, [o.x, o.y - 0.16, 0.08], [o.w + 0.3, 0.16, 0.22], sill, 'n');
}

/** A wall of any outline with its windows. Ways through it must reach its foot and stand in order. */
export function pierced(
	c: Clay,
	edge: readonly V2[],
	holes: readonly Hole[],
	skin: Skin,
	how: Sash = {}
): void {
	const ways = holes.filter((o) => (o.sash ?? how).through);
	const notches = ways.flatMap((o): V2[] => {
		const [left, right, ...over] = outline(o, c.detail);
		return [left!, ...over.reverse(), right!];
	});
	const [first, ...rest] = edge;
	const glazed = holes.filter((o) => !ways.includes(o));
	sheet(c, [first!, ...notches, ...rest], c.detail ? glazed.map((o) => edgeOf(c, o)) : [], skin);
	for (const o of holes) sash(c, o, skin, { ...how, ...o.sash });
}

export const oblong = (x0: number, y0: number, x1: number, y1: number): V2[] => [
	[x0, y0],
	[x1, y0],
	[x1, y1],
	[x0, y1]
];

/** A line of moulding along x, `proud` of the wall, returned to it at both ends. The skyline sees
 * a plain board of the same height. */
export function run(
	c: Clay,
	x0: number,
	x1: number,
	y: number,
	profile: readonly V2[],
	skin: Skin,
	proud = 0
): void {
	if (!c.detail) {
		const high = profile.at(-1)![1];
		const out = proud + Math.max(...profile.map(([d]) => d));
		if (high < 0.45 && out < 0.4) return;
		box(c, [(x0 + x1) / 2, y, out / 2], [x1 - x0, high, out], skin, 'n e w');
		return;
	}
	const line: V2[] = [
		[x0, -0.02],
		[x0, proud],
		[x1, proud],
		[x1, -0.02]
	];
	moulding(c, proud ? line : [line[1]!, line[2]!], y, lidded(profile, proud), skin, false);
}

/** A flat pier with its base and capital. The skyline sees a plain strip, and only if the pier is
 * strong or, with `far`, of another colour than its wall. */
export function pier(
	c: Clay,
	x: number,
	y: number,
	w: number,
	h: number,
	proud: number,
	skin: Skin,
	far = false
): void {
	if (c.detail) pilaster(c, x, y, w, h, proud, skin);
	else if (far) box(c, [x, y, proud / 2], [w, h, proud], skin, 'n up down');
}

/** A raised frame around an opening; from the skyline the hole alone is enough. */
export function frame(
	c: Clay,
	o: Opening,
	wide: number,
	proud: number,
	skin: Skin,
	sill = true,
	far = false
): void {
	if (c.detail) surround(c, o, wide, proud, skin, sill);
	else if (far)
		for (const [x, y, w, h] of [
			[o.x - (o.w + wide) / 2, o.y, wide, o.h],
			[o.x + (o.w + wide) / 2, o.y, wide, o.h],
			[o.x, o.y + o.h, o.w + 2 * wide, wide]
		] as const)
			box(c, [x, y, proud / 2], [w, h, proud], skin, 'n up down e w');
}

/** A flat field over a ring of any shape, given as seen from outside like all rings. */
export function lid(c: Clay, ring: readonly V2[], y: number, skin: Skin): void {
	const cuts = ShapeUtils.triangulateShape(
		ring.map(([x, z]) => new Vector2(x, -z)),
		[]
	);
	c.flat(
		ring.map(([x, z]): V3 => [x, y, z]),
		skin,
		{ normals: ring.map((): V3 => [0, 1, 0]) },
		cuts
	);
}

/** The same with courtyards left open. */
export function lidAround(
	c: Clay,
	ring: readonly V2[],
	holes: readonly V2[][],
	y: number,
	skin: Skin
): void {
	const to = (r: readonly V2[]) => r.map(([x, z]) => new Vector2(x, -z));
	const all = [...ring, ...holes.flat()];
	c.flat(
		all.map(([x, z]): V3 => [x, y, z]),
		skin,
		{ normals: all.map((): V3 => [0, 1, 0]) },
		ShapeUtils.triangulateShape(to(ring), holes.map(to))
	);
}

const BLOOM = skin('flowers', 0xa8483a);
/** A box of geraniums along x, hanging over the rail it stands on. */
export function geraniums(c: Clay, length: number, y: number, z: number): void {
	const n = c.detail ? Math.max(Math.round(length / 0.55), 1) : 1;
	for (let i = 0; i < n; i++) {
		const [w, wild] = [length / n, Math.sin(i * 12.9) * 0.09];
		const x = (i + 0.5) * w;
		const at = (dx: number, dy: number, dz: number): V3 => [x + dx, y + dy, z + dz];
		const [a, b, h] = [-w * 0.52, w * 0.52, 0.55 + wild];
		const [p, q] = [0.3 + wild * 0.6, 0.12];
		c.flat(
			[at(a, -0.46 + wild, p), at(b, -0.42 - wild, p), at(b, 0.1, p + q), at(a, 0.1, p + q)],
			BLOOM
		);
		c.flat([at(a, 0.1, p + q), at(b, 0.1, p + q), at(b, h, 0.05), at(a, h, 0.05)], BLOOM);
		c.flat([at(b, 0.1, -0.3), at(a, 0.1, -0.3), at(a, h, 0.05), at(b, h, 0.05)], BLOOM);
	}
}

/** An awning of bent copper sheets over shop windows: it sweeps out from the wall and hangs a hem. */
export function awning(
	c: Clay,
	x0: number,
	x1: number,
	y: number,
	[out, drop]: readonly [number, number],
	copper: Skin
): void {
	const n = c.detail ? 5 : 1;
	const sheets = c.detail ? Math.round((x1 - x0) / 0.62) : 1;
	// Steep under the wall, then flatter and flatter: a quarter of an oval.
	const at = (t: number): V2 => {
		const a = (t * Math.PI) / 2;
		return [out * (1 - Math.cos(a)), y - drop * Math.sin(a)];
	};
	const points = Array.from({ length: n + 1 }, (_, i) => at(i / n));
	const dark = dim(copper, 0.42);
	for (let k = 0; k < sheets; k++) {
		const [a, b] = [x0 + ((x1 - x0) * k) / sheets, x0 + ((x1 - x0) * (k + 1)) / sheets];
		for (let i = 0; i < n; i++) {
			const [[z0, y0], [z1, y1]] = [points[i]!, points[i + 1]!];
			c.flat(
				[
					[a, y1, z1],
					[b, y1, z1],
					[b, y0, z0],
					[a, y0, z0]
				],
				copper
			);
			c.flat(
				[
					[b, y1 - 0.02, z1],
					[a, y1 - 0.02, z1],
					[a, y0 - 0.02, z0],
					[b, y0 - 0.02, z0]
				],
				dark
			);
			// The standing seam between two sheets.
			if (c.detail && k)
				c.flat(
					[
						[a, y1, z1 + 0.05],
						[a + 0.05, y1 + 0.05, z1],
						[a + 0.05, y0 + 0.06, z0],
						[a, y0, z0]
					],
					dark
				);
		}
	}
	const [z, low] = points[n]!;
	box(c, [(x0 + x1) / 2, low - 0.42, z], [x1 - x0, 0.42, 0.06], dark, 'none');
	if (!c.detail) return;
	for (const x of [x0, x1])
		c.flat(
			(x === x0 ? points : [...points].reverse())
				.map(([pz, py]): V3 => [x, py - 0.01, pz])
				.concat(
					x === x0
						? [
								[x, low - 0.4, z],
								[x, low - 0.4, 0]
							]
						: [
								[x, low - 0.4, 0],
								[x, low - 0.4, z]
							]
				),
			dark
		);
}

/** A gateway the city already has in this house (yards/plan.ts): its mouths, size and heights. */
export type Gate = {
	from: V2;
	to: V2;
	wide: number;
	high: number;
	low: number;
	far: number;
	vault: boolean;
};

/** The mouths of the gateways in the wall from a to b, whose foot is at `y`; lined halfway through. */
export function mouthsOn(gates: readonly Gate[], a: V2, b: V2, y: number): Hole[] {
	const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
	return gates.flatMap(({ from, to, wide, high, low, far, vault }) => {
		const deep = Math.hypot(to[0] - from[0], to[1] - from[1]) / 2 + 0.05;
		return [from, to].flatMap(([x, z]): Hole[] => {
			const along = (x - a[0]) * ux + (z - a[1]) * uz;
			const off = Math.abs((x - a[0]) * uz - (z - a[1]) * ux);
			if (off > 0.5 || along < wide / 2 || along > l - wide / 2) return [];
			const crown = Math.max(low, far) + high - y;
			const sash = { through: true, deep };
			return [{ x: along, y: -1.5, w: wide, h: crown + 1.5, head: vault ? 'low' : 'flat', sash }];
		});
	});
}

/** One step of a gable: it stands `half[0]` wide on y[0] and sweeps in to `half[1]` at y[1]; `deep`
 * metres thick, with a coping of `stone` along the sweep. */
export function sweep(
	c: Clay,
	mid: number,
	y: readonly [number, number],
	half: readonly [number, number],
	holes: readonly Hole[],
	wall: Skin,
	stone: Skin,
	{ deep = 1, bend = 1, glass = LEAD as Skin } = {}
): void {
	const n = c.detail ? 10 : 3;
	// A quarter of an oval that hollows the corner out; `bend` 0 would be a straight slope.
	const line = Array.from({ length: n + 1 }, (_, i): V2 => {
		const a = ((i / n) * Math.PI) / 2;
		const [u, v] = [1 - Math.sin(a), 1 - Math.cos(a)];
		const t = i / n;
		return [
			half[1] + (half[0] - half[1]) * (u * bend + (1 - t) * (1 - bend)),
			y[0] + (y[1] - y[0]) * (v * bend + t * (1 - bend))
		];
	});
	const edge: V2[] = [
		...line.map(([x, h]): V2 => [mid + x, h]),
		...[...line].reverse().map(([x, h]): V2 => [mid - x, h])
	];
	pierced(c, edge, holes, wall, { glass, deep: 0.5 });
	c.at(2 * mid, 0, -deep, Math.PI, () =>
		pierced(
			c,
			edge.map(([x, h]): V2 => [x, h]),
			[],
			wall
		)
	);
	const [out, up] = [0.22, 0.3];
	for (let i = 0; i < n; i++)
		for (const s of [1, -1]) {
			const [[ax, ay], [bx, by]] = [line[i]!, line[i + 1]!];
			const lay = (...p: V3[]) => c.flat(s > 0 ? p : p.reverse(), stone);
			const [a, b, d, e] = [mid + s * ax, mid + s * bx, mid + s * (ax + up), mid + s * (bx + up)];
			lay([d, ay, out], [d, ay, -deep - out], [e, by, -deep - out], [e, by, out]);
			lay([a, ay, out], [d, ay, out], [e, by, out], [b, by, out]);
			if (c.detail) lay([a, ay, 0], [a, ay, out], [b, by, out], [b, by, 0]);
		}
}
