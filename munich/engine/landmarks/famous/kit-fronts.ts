// What long town fronts share: roofs over bent wings with their dormers and chimneys, architecture
// that is only painted on the plaster, and window rows with frames.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Glazing, type Opening, surround, wall } from '../kit/openings';
import { dormer } from '../kit/ornament';
import { box, cornice, ledge, lidded, moulding } from '../kit/shapes';
import { dim, type Skin } from '../kit/skins';

/** How far painted things lie off the wall, so that no distance makes them flicker. */
const LAID = 0.035;

/** A straight run of a moulding along the wall of the frame. */
export function band(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	profile: readonly V2[],
	skin: Skin,
	proud = 0
): void {
	const run: V2[] = [
		[x0, proud],
		[x1, proud]
	];
	moulding(c, run, y, lidded(profile, proud), skin, false);
}
export const string = (c: Clay, x: readonly [number, number], y: number, h: number, skin: Skin) =>
	band(c, x, y, ledge(h * 0.5, h), skin);
export const eaves = (c: Clay, x: readonly [number, number], y: number, h: number, skin: Skin) =>
	band(c, x, y, cornice(h * 0.9, h), skin);

/** A painted field from (x0,y0) to (x1,y1); `fade` darkens its left, right, foot or top. */
export function wash(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	skin: Skin,
	{ off = LAID, fade = [1, 1, 1, 1] as readonly number[] } = {}
): void {
	c.flat(
		[
			[x0, y0, off],
			[x1, y0, off],
			[x1, y1, off],
			[x0, y1, off]
		],
		skin,
		{ shade: fade }
	);
}

/** Any painted outline, corners counter-clockwise. */
export function patchwork(c: Clay, ring: readonly V2[], skin: Skin, off = LAID): void {
	c.flat(
		ring.map(([x, y]): V3 => [x, y, off]),
		skin
	);
}

/** A flat painted ring around a field: its lit and its shaded sides differ, as a painter does it. */
export function framed(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	w: number,
	skin: Skin,
	off = LAID
): void {
	const lit = dim(skin, 1.12);
	const dark = dim(skin, 0.78);
	wash(c, [x0 - w, y1, x1 + w, y1 + w], lit, { off });
	wash(c, [x0 - w, y0 - w, x1 + w, y0], dark, { off });
	wash(c, [x0 - w, y0, x0, y1], lit, { off });
	wash(c, [x1, y0, x1 + w, y1], dark, { off });
}

/** The height of a roof's ridge over the eaves, and where the ridge lies between front and back. */
export type Saddle = {
	rise: number;
	/** One share for all corners, or one for each. */
	at?: number | readonly number[];
	gables?: Skin;
	over?: number;
	closed?: boolean;
};

/** A pitched roof over a bent wing: `outer` and `inner` are its two eaves, corner by corner. */
export function saddle(
	c: Clay,
	outer: readonly V2[],
	inner: readonly V2[],
	y: number,
	skin: Skin,
	{ rise, at = 0.5, gables, over = 0.4, closed = false }: Saddle
): V3[] {
	const n = outer.length;
	const mix = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	const ridge = outer.map((p, i): V3 => {
		const [x, z] = mix(p, inner[i]!, typeof at === 'number' ? at : at[i]!);
		return [x, y + rise, z];
	});
	const edge = (p: V2, top: V3): V3 => {
		const l = Math.hypot(top[0] - p[0], top[2] - p[1]) || 1;
		const k = over / l;
		return [p[0] - (top[0] - p[0]) * k, y - rise * k, p[1] - (top[2] - p[1]) * k];
	};
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const j = (i + 1) % n;
		const [r, s] = [ridge[i]!, ridge[j]!];
		c.flat([edge(outer[i]!, r), edge(outer[j]!, s), s, r], skin);
		c.flat([edge(inner[j]!, s), edge(inner[i]!, r), r, s], skin);
	}
	if (gables && !closed) {
		const end = (i: number): V3[] => [
			[inner[i]![0], y, inner[i]![1]],
			[outer[i]![0], y, outer[i]![1]],
			ridge[i]!
		];
		c.flat(end(0), gables);
		c.flat(end(n - 1).reverse(), gables);
	}
	return ridge;
}

/** Dormers in rows on the slope that begins at the eaves of the wall's frame. */
export function dormers(
	c: Clay,
	xs: readonly number[],
	y: number,
	pitch: number,
	[up, w, h]: readonly [number, number, number],
	stone: Skin,
	roof: Skin,
	glass: Skin
): void {
	for (const x of xs)
		c.at(x, y + up, -up / pitch, 0, () => dormer(c, w, h, pitch, stone, roof, glass));
}

/** A chimney with its cap and two pots. */
export function chimney(c: Clay, [x, y, z]: V3, w: number, h: number, skin: Skin, turn = 0): void {
	c.at(x, y, z, turn, () => {
		box(c, [0, 0, 0], [w, h, w * 0.62], skin);
		box(c, [0, h, 0], [w * 1.18, 0.16, w * 0.8], dim(skin, 0.8), 'none');
		if (!c.detail) return;
		for (const s of [-0.24, 0.24])
			box(c, [s * w, h + 0.16, 0], [w * 0.24, 0.4, w * 0.24], dim(skin, 0.55));
	});
}

/** One storey of a wall: its windows cut in, each with a raised frame when `frame` is given. */
export function storey(
	c: Clay,
	box4: readonly [number, number, number, number],
	holes: readonly (Opening & { fill?: Glazing })[],
	skin: Skin,
	fill: Glazing,
	frame?: { wide: number; proud: number; skin: Skin }
): void {
	wall(c, box4, holes, skin, fill);
	if (!frame) return;
	for (const o of holes)
		if (!(o.fill ?? fill).through) surround(c, o, frame.wide, frame.proud, frame.skin, o.y > 0.3);
}

/** A pointed or round blind arch as a painted or moulded strip around an opening. */
export function hood(c: Clay, o: Opening, wide: number, proud: number, skin: Skin): void {
	surround(c, o, wide, proud, skin, false);
}

/** The corners of a pane laid on the one clear piece of the picture of a window, so that a large
 * window shows only the bars that are moulded, and still a hint of curtain at its side. */
export function clear(ring: readonly V2[]): V2[] {
	const xs = ring.map(([x]) => x);
	const ys = ring.map(([, y]) => y);
	const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
	const [w, h] = [Math.max(...xs) - x0 || 1, Math.max(...ys) - y0 || 1];
	return ring.map(([x, y]): V2 => [0.17 + ((x - x0) / w) * 0.27, 0.4 + ((y - y0) / h) * 0.25]);
}

/** A round bump of stucco on a wall, `w` by `h` from its middle and `out` metres thick. */
export function bead(
	c: Clay,
	[x, y]: V2,
	[w, h, out]: readonly [number, number, number],
	s: Skin,
	sides = 6
): void {
	const spot = (i: number, k: number, z: number): V3 => {
		const a = ((i + 0.5) / sides) * Math.PI * 2;
		return [x + Math.cos(a) * w * k, y + Math.sin(a) * h * k, z];
	};
	const lean = (i: number, k: number): V3 => {
		const a = ((i + 0.5) / sides) * Math.PI * 2;
		const l = Math.hypot(k, 1);
		return [(Math.cos(a) * k) / l, (Math.sin(a) * k) / l, 1 / l];
	};
	for (let i = 0; i < sides; i++) {
		const j = i + 1;
		c.flat([spot(i, 1, 0), spot(j, 1, 0), spot(j, 0.72, out * 0.7), spot(i, 0.72, out * 0.7)], s, {
			normals: [lean(i, 4), lean(j, 4), lean(j, 1), lean(i, 1)]
		});
		c.flat([spot(i, 0.72, out * 0.7), spot(j, 0.72, out * 0.7), [x, y, out]], s, {
			normals: [lean(i, 1), lean(j, 1), [0, 0, 1]]
		});
	}
}
