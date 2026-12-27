// What the big churches of around 1900 share and the older ones lack: spires with ribs and
// crockets, steep gables over portals, rose windows, stepped buttresses.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from '../kit/clay';
import { type Glazing, jamb, lamplit, type Opening, sheet, wall } from '../kit/openings';
import { limb } from '../kit/ornament';
import { box, moulding, polygon, prism } from '../kit/shapes';
import { LEAD, PANES, type Skin } from '../kit/skins';

/** A steep pointed roof over a tower of many sides, with ribs and buds of leaves along them. */
export function spire(
	c: Clay,
	{ sides, r, phase = 0, rib = 0.14, buds = 0 }: SpireShape,
	[y0, y1]: readonly [number, number],
	skin: Skin,
	edge = skin
): void {
	const ring = polygon(sides, r, phase);
	prism(c, ring, y0, y1, skin, { taper: 0, about: [0, 0] });
	if (!c.detail) return;
	for (const [x, z] of ring) {
		if (rib) limb(c, [x, y0, z], [x * 0.03, y1, z * 0.03], rib, edge, 0.5, 4);
		for (let k = 1; k <= buds; k++) {
			const t = k / (buds + 1);
			const s = (0.3 + r * 0.05) * (1 - t * 0.45);
			const [px, pz] = [x * (1 - t) * 1.05, z * (1 - t) * 1.05];
			box(c, [px, y0 + (y1 - y0) * t, pz], [s, s * 1.1, s], edge, 'down');
		}
	}
}
type SpireShape = { sides: number; r: number; phase?: number; rib?: number; buds?: number };

/** The stone flower on top of a spire, or on the point of a gable. */
export function flower(c: Clay, [x, y, z]: V3, h: number, skin: Skin): void {
	const w = h * 0.14;
	box(c, [x, y, z], [w, h, w], skin);
	if (!c.detail) return;
	box(c, [x, y + h * 0.42, z], [h * 0.62, h * 0.2, w * 1.2], skin, 'none');
	box(c, [x, y + h * 0.42, z], [w * 1.2, h * 0.2, h * 0.62], skin, 'none');
	box(c, [x, y + h * 0.95, z], [w * 1.7, w * 1.7, w * 1.7], skin, 'none');
}

/** A steep gable standing free in front of a wall, its foot at y, with leaves along its edges. */
export function wimperg(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	rise: number,
	skin: Skin,
	{ thick = 0.35, buds = 5, field = skin, eye = 0 } = {}
): void {
	const mid = (x0 + x1) / 2;
	const half = (x1 - x0) / 2;
	const corners: V2[] = [
		[x0, y],
		[x1, y],
		[mid, y + rise]
	];
	if (!c.detail) {
		sheet(c, corners, [], field, thick);
		return;
	}
	const hole = eye ? [circle(mid, y + rise * 0.34, eye, 12)] : [];
	sheet(c, corners, hole, field, thick * 0.5);
	for (const q of hole) {
		jamb(c, q, thick * 0.5, 0, skin);
		sheet(c, q, [], { ...skin, tint: [0.03, 0.03, 0.035] }, 0.02);
	}
	const t = Math.min(half * 0.16, 0.5);
	const lean = Math.atan2(rise, half);
	for (const s of [-1, 1]) {
		const foot = mid + s * half;
		const up = (a: number, b: number, z: number): V3 => [
			foot - s * Math.cos(lean) * a + s * Math.sin(lean) * b,
			y + Math.sin(lean) * a + Math.cos(lean) * b,
			z
		];
		const l = Math.hypot(half, rise) + t * 0.6;
		const face = (...p: V3[]) => c.flat(s < 0 ? p : p.reverse(), skin);
		face(up(0, -t, thick), up(l, -t, thick), up(l, t * 0.4, thick), up(0, t * 0.4, thick));
		face(up(0, t * 0.4, thick), up(l, t * 0.4, thick), up(l, t * 0.4, 0), up(0, t * 0.4, 0));
		face(up(0, -t, thick * 0.5), up(l, -t, thick * 0.5), up(l, -t, thick), up(0, -t, thick));
		for (let k = 1; k <= buds; k++) {
			const [px, py] = up((l * k) / (buds + 1), t * 0.7, 0);
			box(c, [px, py - t * 0.5, thick * 0.55], [t * 0.95, t * 1.15, t * 0.95], skin, 'down');
		}
	}
	flower(c, [mid, y + rise, thick * 0.5], Math.min(Math.max(half * 0.45, 0.9), 2.2), skin);
}

export const circle = (x: number, y: number, r: number, n: number, phase = 0): V2[] =>
	Array.from({ length: n }, (_, i): V2 => {
		const a = phase + (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r];
	});

/** A round window full of stone petals around a round eye, `deep` metres behind its rim. */
export function rose(
	c: Clay,
	[x, y]: V2,
	r: number,
	skin: Skin,
	{ petals = 12, deep = 0.24, glass = LEAD, inner = true } = {}
): void {
	const n = c.detail ? 36 : 8;
	const rim = circle(x, y, r, n);
	const lit = lamplit(c, glass, { x, y, w: r, h: r, head: 'round' } as Opening);
	if (!c.detail) {
		sheet(c, rim, [], lit, 0.02);
		return;
	}
	jamb(c, rim, 0, -deep, skin);
	sheet(c, rim, [], lit, -deep);
	const holes: V2[][] = [circle(x, y, r * 0.17, 10)];
	for (let i = 0; i < petals; i++) {
		const a = (i / petals) * Math.PI * 2;
		const at = (q: number, w: number): V2 => [
			x + Math.cos(a) * r * q - Math.sin(a) * r * w,
			y + Math.sin(a) * r * q + Math.cos(a) * r * w
		];
		const w = Math.PI / petals;
		const petal: V2[] = [
			at(0.25, -0.035),
			at(0.6, -0.55 * w + 0.01),
			at(0.68, -0.4 * w),
			at(0.72, 0),
			at(0.68, 0.4 * w),
			at(0.6, 0.55 * w - 0.01),
			at(0.25, 0.035)
		];
		holes.push(petal);
		if (!inner) continue;
		const b = a + w;
		const q = r * 0.095 * (12 / petals);
		holes.push(circle(x + Math.cos(b) * r * 0.83, y + Math.sin(b) * r * 0.83, q, 7));
	}
	const front = -deep + 0.18;
	sheet(c, rim, holes, skin, front);
	for (const hole of holes) jamb(c, hole, front, -deep, skin);
}

/** A buttress leaning on a wall: each step stands out less, with a sloping stone between. */
export function buttress(
	c: Clay,
	x: number,
	w: number,
	steps: readonly (readonly [top: number, out: number])[],
	skin: Skin,
	cover = skin,
	foot = -1.5
): void {
	if (!c.detail) {
		const [top, out] = [steps.at(-1)![0], steps[0]![1]];
		if (out > 0.8) box(c, [x, foot, out / 2], [w, top - foot, out], skin, 'n down up');
		return;
	}
	let y = foot;
	steps.forEach(([top, out], i) => {
		box(c, [x, y, out / 2], [w, top - y, out], skin, 'n down up');
		const next = steps[i + 1]?.[1] ?? 0;
		const [a, b, e] = [x - w / 2, x + w / 2, top + (out - next) * 1.1];
		const [p, q]: V3[] = [
			[a, top, out],
			[b, top, out]
		] as V3[];
		c.flat([p!, q!, [b, e, next], [a, e, next]], cover);
		c.flat([q!, [b, top, next], [b, e, next]], skin);
		c.flat([[a, top, next], p!, [a, e, next]], skin);
		y = top;
	});
}

/** A flat roof or floor over a ring of any outline, seen from above. */
export function deck(c: Clay, ring: readonly V2[], y: number, skin: Skin): void {
	const flat = ring.map(([x, z]) => new Vector2(x, z));
	const up = ring.map((): V3 => [0, 1, 0]);
	const points = ring.map(([x, z]): V3 => [x, y, z]);
	const cuts = ShapeUtils.triangulateShape(flat, []).map(([a, b, d]) => {
		const [p, q, r] = [flat[a!]!, flat[b!]!, flat[d!]!];
		const turn = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
		return turn > 0 ? [a!, d!, b!] : [a!, b!, d!];
	});
	c.flat(points, skin, { normals: up }, cuts);
}

/** An arched opening in five corners, `by` metres wider but for its sill: enough for the skyline. */
function five({ x, y, w, h, head }: Opening, by = 0): V2[] {
	const [half, top] = [w / 2 + by, y + h + by];
	const foot: V2[] = [
		[x - half, y],
		[x + half, y]
	];
	// Nobody sees the arch of a small window from there.
	if (head === 'flat' || w < 1.7) return [...foot, [x + half, top], [x - half, top]];
	const spring = top - half * (head === 'point' ? 1.35 : 0.75);
	return [...foot, [x + half, spring], [x, top], [x - half, spring]];
}

/**
 * A wall with windows as in kit/openings. The skyline gets arches of three corners, a pane without
 * bars, and where the windows have a stone frame that shows from afar, `rim`, a ring of it.
 */
export function windowed(
	c: Clay,
	at: readonly [number, number, number, number],
	holes: readonly (Opening & { fill?: Glazing })[],
	skin: Skin,
	fill: Glazing = {},
	rim?: { skin: Skin; wide: number }
): void {
	if (c.detail || holes.some((o) => (o.fill ?? fill).through)) {
		wall(c, at, holes, skin, fill);
		return;
	}
	const [x0, y0, x1, y1] = at;
	const edge: V2[] = [
		[x0, y0],
		[x1, y0],
		[x1, y1],
		[x0, y1]
	];
	const rims = holes.map((o) => (rim && o.w > 1.7 ? rim.wide : 0));
	const outer = holes.map((o, i) => five(o, rims[i]!));
	sheet(c, edge, outer, skin);
	const deep = ([x, y]: V2): V3 => [x, y, 0];
	holes.forEach((o, i) => {
		const glass = o.fill?.glass ?? fill.glass ?? LEAD;
		const pane = five(o);
		const lit = [LEAD.layer, PANES.layer].includes(glass.layer) ? lamplit(c, glass, o) : glass;
		c.flat(pane.map(deep), lit, { shade: pane.map(() => 0.8) });
		if (!rim || !rims[i]) return;
		const ring = outer[i]!;
		for (let k = 1; k < pane.length; k++) {
			const n = (k + 1) % pane.length;
			c.flat([ring[k]!, ring[n]!, pane[n]!, pane[k]!].map(deep), rim.skin);
		}
	});
}

/** A moulding that only whoever stands near needs to see. */
export const trim: typeof moulding = (c, ...how) => {
	if (c.detail) moulding(c, ...how);
};

/** A roof over a ring whose corners run up to the nearer end of a ridge. */
export function tent(
	c: Clay,
	ring: readonly V2[],
	y: number,
	ends: readonly [V3, V3],
	skin: Skin
): void {
	const far = ([x, z]: V2, e: V3) => Math.hypot(x - e[0], z - e[2]);
	const up = (p: V2) => (far(p, ends[0]) <= far(p, ends[1]) ? ends[0] : ends[1]);
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		const [p, q] = [up(a), up(b)];
		const foot: V3[] = [
			[a[0], y, a[1]],
			[b[0], y, b[1]]
		];
		c.flat(p === q ? [...foot, p] : [...foot, q, p], skin);
	});
}

/** A frieze of small round arches, the mark of the Romanesque, standing `proud` of the wall. */
export function roundArches(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	proud: number,
	each: number,
	skin: Skin
): void {
	if (!c.detail) return;
	const n = Math.max(Math.round((x1 - x0) / each), 1);
	const w = (x1 - x0) / n;
	const foot: V2[] = [];
	for (let i = 0; i < n; i++) {
		const [x, r] = [x0 + (i + 0.5) * w, w * 0.38];
		foot.push([x - w / 2, y], [x - r, y]);
		for (const a of [0.75, 0.5, 0.25])
			foot.push([x + Math.cos(a * Math.PI) * r, y + Math.sin(a * Math.PI) * r]);
		foot.push([x + r, y]);
	}
	foot.push([x1, y]);
	sheet(c, [...foot, [x1, y + h], [x0, y + h]], [], skin, proud);
	for (let i = 0; i + 1 < foot.length; i++) {
		const [a, b] = [foot[i]!, foot[i + 1]!];
		c.flat(
			[
				[a[0], a[1], 0],
				[b[0], b[1], 0],
				[b[0], b[1], proud],
				[a[0], a[1], proud]
			],
			skin,
			{ shade: [0.5, 0.5, 0.9, 0.9] }
		);
	}
}
