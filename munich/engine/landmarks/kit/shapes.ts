// The plain shapes everything is put together from: boxes, prisms, mouldings, turned bodies, roofs.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from './clay';
import type { Skin } from './skins';

/** A box by its middle and its foot. `open` names faces nobody sees: n e s w up down. */
export function box(
	c: Clay,
	[x, y, z]: V3,
	[w, h, d]: V3,
	skin: Skin,
	open = 'down',
	top = skin
): void {
	const [a, b] = [x - w / 2, x + w / 2];
	const [p, q] = [z - d / 2, z + d / 2];
	const t = y + h;
	const face = (name: string, s: Skin, ...points: V3[]) => {
		if (!open.split(' ').includes(name)) c.flat(points, s);
	};
	face('s', skin, [a, y, q], [b, y, q], [b, t, q], [a, t, q]);
	face('n', skin, [b, y, p], [a, y, p], [a, t, p], [b, t, p]);
	face('e', skin, [b, y, q], [b, y, p], [b, t, p], [b, t, q]);
	face('w', skin, [a, y, p], [a, y, q], [a, t, q], [a, t, p]);
	face('up', top, [a, t, q], [b, t, q], [b, t, p], [a, t, p]);
	face('down', skin, [a, y, p], [b, y, p], [b, y, q], [a, y, q]);
}

export const area = (ring: readonly V2[]) =>
	ring.reduce((sum, [x, z], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		return sum + (x * v - u * z) / 2;
	}, 0);

/** Turns a ring so that its walls look outwards when it is walked in order. */
export const outward = (ring: readonly V2[]): V2[] =>
	area(ring) > 0 ? [...ring].reverse() : [...ring];

export const polygon = (sides: number, r: number, phase = 0, x = 0, z = 0): V2[] =>
	outward(
		Array.from({ length: sides }, (_, i): V2 => {
			const a = phase + (i / sides) * Math.PI * 2;
			return [x + Math.cos(a) * r, z + Math.sin(a) * r];
		})
	);

export const rectangle = (w: number, d: number, x = 0, z = 0): V2[] => [
	[x - w / 2, z + d / 2],
	[x + w / 2, z + d / 2],
	[x + w / 2, z - d / 2],
	[x - w / 2, z - d / 2]
];

export const middle = (ring: readonly V2[]): V2 => [
	ring.reduce((s, p) => s + p[0], 0) / ring.length,
	ring.reduce((s, p) => s + p[1], 0) / ring.length
];

/** Moves every wall of a ring outwards by `by` metres and lets the corners meet again. */
export function grow(ring: readonly V2[], by: number, closed = true): V2[] {
	const n = ring.length;
	const side = (i: number): V2 | null => {
		if (!closed && (i < 0 || i >= n - 1)) return null;
		const a = ring[(i + n) % n]!;
		const b = ring[(i + 1 + n) % n]!;
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
	};
	return ring.map(([x, z], i): V2 => {
		const p = side(i - 1) ?? side(i)!;
		const q = side(i) ?? p;
		const k = by / Math.max(1 + p[0] * q[0] + p[1] * q[1], 0.25);
		return [x + (p[0] + q[0]) * k, z + (p[1] + q[1]) * k];
	});
}

export type Lids = { top?: Skin | null; foot?: Skin; taper?: number; about?: V2 };

/** A ring pulled up from y0 to y1; `taper` shrinks its top, 0 brings it to a point. */
export function prism(
	c: Clay,
	ring: readonly V2[],
	y0: number,
	y1: number,
	skin: Skin,
	{ top = null, foot, taper = 1, about = middle(ring) }: Lids = {}
): void {
	const [mx, mz] = about;
	const high = ring.map(([x, z]): V2 => [mx + (x - mx) * taper, mz + (z - mz) * taper]);
	ring.forEach(([ax, az], i) => {
		const j = (i + 1) % ring.length;
		const [bx, bz] = ring[j]!;
		const points: V3[] = [
			[ax, y0, az],
			[bx, y0, bz],
			[high[j]![0], y1, high[j]![1]]
		];
		if (taper > 0) points.push([high[i]![0], y1, high[i]![1]]);
		c.flat(points, skin);
	});
	if (top && taper > 0) cap(c, high, y1, top);
	if (foot) cap(c, ring, y0, foot, true);
}

/** Closes a ring that bulges outwards everywhere. */
export function cap(c: Clay, ring: readonly V2[], y: number, skin: Skin, below = false): void {
	const points = ring.map(([x, z]): V3 => [x, y, z]);
	c.flat(below ? points.reverse() : points, skin);
}

/** Closes a ring of any shape from above, notches and all. */
export function lid(c: Clay, ring: readonly V2[], y: number, skin: Skin): void {
	const flat = ring.map(([x, z]) => new Vector2(x, -z));
	const turned = ShapeUtils.isClockWise(flat);
	const points = (turned ? [...ring].reverse() : ring).map(([x, z]): V3 => [x, y, z]);
	const cuts = ShapeUtils.triangulateShape(turned ? flat.reverse() : flat, []);
	c.flat(points, skin, {}, cuts);
}

/**
 * A moulding drawn along a ring: `profile` runs from its foot to its top as [out, up] in metres,
 * and the corners are mitred.
 */
export function moulding(
	c: Clay,
	ring: readonly V2[],
	y: number,
	profile: readonly V2[],
	skin: Skin,
	closed = true
): void {
	const rings = profile.map(([out]) => grow(ring, out, closed));
	const n = closed ? ring.length : ring.length - 1;
	for (let k = 0; k + 1 < profile.length; k++)
		for (let i = 0; i < n; i++) {
			const j = (i + 1) % ring.length;
			const [low, high] = [rings[k]!, rings[k + 1]!];
			const [y0, y1] = [y + profile[k]![1], y + profile[k + 1]![1]];
			c.flat(
				[
					[low[i]![0], y0, low[i]![1]],
					[low[j]![0], y0, low[j]![1]],
					[high[j]![0], y1, high[j]![1]],
					[high[i]![0], y1, high[i]![1]]
				],
				skin
			);
		}
}

/** The usual mouldings, by how far they stand out and how high they are. */
export const ledge = (out: number, high: number): V2[] => [
	[0, 0],
	[out, high * 0.35],
	[out, high * 0.8],
	[0, high]
];
export const cornice = (out: number, high: number): V2[] => [
	[0, 0],
	[out * 0.22, high * 0.18],
	[out * 0.3, high * 0.42],
	[out * 0.85, high * 0.62],
	[out, high * 0.72],
	[out, high * 0.96],
	[0, high]
];

/**
 * A moulding on something that stands `proud` of its wall: its top runs back to the wall, or one
 * looks down behind it from above.
 */
export function lidded(profile: readonly V2[], proud: number): V2[] {
	const [out, up] = profile.at(-1)!;
	return proud > 0 && !out ? [...profile.slice(0, -1), [-proud, up]] : [...profile];
}

export type Turning = {
	sides?: number;
	/** True keeps the sides flat, as on an eight-sided tower. */
	faces?: boolean;
	phase?: number;
	from?: number;
	to?: number;
};

/** A turned body: `profile` runs from foot to top as [radius, height]. */
export function lathe(c: Clay, profile: readonly V2[], skin: Skin, how: Turning = {}): void {
	const { sides = 16, faces = false, phase = 0, from = 0, to = Math.PI * 2 } = how;
	const slopes = profile.slice(1).map(([r, y], k): V2 => {
		const [r0, y0] = profile[k]!;
		const l = Math.hypot(r - r0, y - y0) || 1;
		return [(y - y0) / l, -(r - r0) / l];
	});
	// Two pieces of the profile share a normal unless they meet at a real edge.
	const soft = (k: number, end: 0 | 1): V2 => {
		const here = slopes[k]!;
		const next = slopes[end ? k + 1 : k - 1];
		if (!next || here[0] * next[0] + here[1] * next[1] < 0.72) return here;
		return [here[0] + next[0], here[1] + next[1]];
	};
	const widest = Math.max(...profile.map((p) => p[0]), 0.01);
	const around = (i: number) => phase + from + ((to - from) * i) / sides;
	for (let k = 0, run = 0; k < slopes.length; k++) {
		const [[r0, y0], [r1, y1]] = [profile[k]!, profile[k + 1]!];
		const [n0, n1] = [soft(k, 0), soft(k, 1)];
		const next = run + Math.hypot(r1 - r0, y1 - y0);
		for (let i = 0; i < sides; i++) {
			// Walked so that the outside is the front.
			const [a, b] = [around(i + 1), around(i)];
			const [na, nb] = faces ? [(a + b) / 2, (a + b) / 2] : [a, b];
			const at = (r: number, y: number, t: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r];
			const n = (s: V2, t: number): V3 => [s[0] * Math.cos(t), s[1], s[0] * Math.sin(t)];
			const [ua, ub] = [(-a * widest) / skin.span, (-b * widest) / skin.span];
			const [v0, v1] = [run / skin.span, next / skin.span];
			const points: V3[] = [at(r0, y0, a), at(r0, y0, b), at(r1, y1, b), at(r1, y1, a)];
			const normals = [n(n0, na), n(n0, nb), n(n1, nb), n(n1, na)];
			const uv: V2[] = [
				[ua, v0],
				[ub, v0],
				[ub, v1],
				[ua, v1]
			];
			const keep = [0, 1, 2, 3].filter((q) => (q > 1 ? r1 > 0 || q === 2 : r0 > 0 || q === 0));
			c.flat(
				keep.map((q) => points[q]!),
				skin,
				{ normals: keep.map((q) => normals[q]!), uv: keep.map((q) => uv[q]!) }
			);
		}
		run = next;
	}
}

export type RoofShape = {
	/** How far the ridge ends short of each gable: 0 is an upright gable. */
	hips?: [number, number];
	over?: number;
	gables?: Skin;
};

/** A pitched roof over a rectangle, its ridge along x. */
export function gable(
	c: Clay,
	[x0, z0, x1, z1]: readonly [number, number, number, number],
	y: number,
	rise: number,
	skin: Skin,
	{ hips = [0, 0], over = 0.4, gables }: RoofShape = {}
): void {
	const mid = (z0 + z1) / 2;
	const drop = (over * rise) / ((z1 - z0) / 2);
	const [a, b] = [x0 - (hips[0] ? over : 0), x1 + (hips[1] ? over : 0)];
	const [n, s, foot] = [z0 - over, z1 + over, y - drop];
	const ridgeA: V3 = [x0 + hips[0], y + rise, mid];
	const ridgeB: V3 = [x1 - hips[1], y + rise, mid];
	c.flat([[a, foot, s], [b, foot, s], ridgeB, ridgeA], skin);
	c.flat([[b, foot, n], [a, foot, n], ridgeA, ridgeB], skin);
	const west: V3[] = [[a, foot, n], [a, foot, s], ridgeA];
	const east: V3[] = [[b, foot, s], [b, foot, n], ridgeB];
	if (hips[0] || gables) c.flat(west, hips[0] ? skin : gables!);
	if (hips[1] || gables) c.flat(east, hips[1] ? skin : gables!);
}
