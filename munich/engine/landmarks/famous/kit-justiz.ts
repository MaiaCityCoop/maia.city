// The parts of the neo-baroque of 1890: a dome of glass on a square plan, obelisks, bent gables,
// carved shields, seated figures, and the hoods over a palace's windows.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from '../kit/clay';
import { sheet } from '../kit/openings';
import { figure, limb, lump } from '../kit/ornament';
import { box, ledge, lidded, moulding, prism, rectangle } from '../kit/shapes';
import { dim, type Skin } from '../kit/skins';

/** A line of moulding along x from x0 to x1, `proud` metres before the wall, returned at its ends. */
export function run(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	profile: readonly V2[],
	skin: Skin,
	proud = 0
): void {
	const line: V2[] = proud
		? [
				[x0, -0.05],
				[x0, proud],
				[x1, proud],
				[x1, -0.05]
			]
		: [
				[x0, 0],
				[x1, 0]
			];
	moulding(c, line, y, lidded(profile, proud), skin, false);
}

/** The underside of something that stands `d` metres before a wall. */
export function soffit(c: Clay, w: number, y: number, d: number, skin: Skin): void {
	c.flat(
		[
			[0, y, 0],
			[w, y, 0],
			[w, y, d],
			[0, y, d]
		],
		dim(skin, 0.7)
	);
}

/** Half a man on a pillar that narrows to its foot, as they stand beside the best windows. */
export function herm(c: Clay, [x, y, z]: V3, h: number, skin: Skin): void {
	const shaft = h * 0.62;
	const [a, b, d] = [0.13, 0.21, 0.2];
	const quad = (...p: V3[]) => c.flat(p, skin);
	const [l, r, f] = [x - a, x + a, z + d * 0.7];
	const [p, q, g] = [x - b, x + b, z + d];
	const t = y + shaft;
	quad([l, y, f], [r, y, f], [q, t, g], [p, t, g]);
	quad([r, y, f], [r, y, z - d], [q, t, z - d], [q, t, g]);
	quad([l, y, z - d], [l, y, f], [p, t, g], [p, t, z - d]);
	box(c, [x, t, z], [0.56, h * 0.17, 0.42], skin, 'n down');
	box(c, [x, t + h * 0.17, z + 0.06], [0.26, h * 0.21, 0.28], skin, 'n up down');
}

/** A stone needle on a base, with a ball on its tip. */
export function obelisk(c: Clay, [x, y, z]: V3, w: number, h: number, skin: Skin): void {
	const foot = h * 0.24;
	if (!c.detail) {
		prism(c, rectangle(w * 1.2, w * 1.2, x, z), y, y + h * 1.05, skin, { taper: 0 });
		return;
	}
	prism(c, rectangle(w * 1.5, w * 1.5, x, z), y, y + foot, skin, { top: skin });
	if (c.detail) {
		moulding(
			c,
			rectangle(w * 1.5, w * 1.5, x, z),
			y + foot - w * 0.3,
			ledge(w * 0.2, w * 0.3),
			skin
		);
	}
	const base = y + foot + (c.detail ? w * 0.24 : 0);
	prism(c, rectangle(w, w, x, z), base, y + h * 0.94, skin, { taper: 0.52, top: skin });
	prism(c, rectangle(w * 0.52, w * 0.52, x, z), y + h * 0.94, y + h, skin, { taper: 0 });
	if (c.detail) lump(c, [x, y + h + w * 0.16, z], [w * 0.22, w * 0.22, w * 0.22], skin, 5);
}

/** A gable that is a piece of a circle, its foot at y; `gap` leaves its middle open for a figure. */
export function bentGable(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	rise: number,
	skin: Skin,
	{ out = 0.5, field = skin, gap = 0, back = false } = {}
): void {
	const half = (x1 - x0) / 2;
	const mid = (x0 + x1) / 2;
	const r = (half * half + rise * rise) / (2 * rise);
	const top = Math.asin(Math.min(half / r, 1));
	const n = c.detail ? Math.max(Math.round(half * 2.2), 5) : 4;
	const t = Math.min(rise * 0.24, 0.7);
	const at = (a: number, by: number): V2 => [
		mid + Math.sin(a) * (r + by),
		y + rise - r + Math.cos(a) * (r + by)
	];
	const angles = Array.from({ length: n + 1 }, (_, i) => -top + (2 * top * i) / n);
	sheet(
		c,
		[
			[x0, y],
			[x1, y],
			...[...angles]
				.reverse()
				.slice(1, -1)
				.map((a) => at(a, 0))
		],
		[],
		field
	);
	// A gable that stands free over the eaves has a back as well.
	if (back)
		c.at(2 * mid, 0, -0.1, Math.PI, () =>
			sheet(
				c,
				[[x0 - 0.1, y], [x1 + 0.1, y], ...[...angles].reverse().map((a) => at(a, t))],
				[],
				field
			)
		);
	for (let i = 0; i < n; i++) {
		const [a, b] = [angles[i]!, angles[i + 1]!];
		if (gap && Math.abs(Math.sin((a + b) / 2) * r) < gap / 2) continue;
		const [p, q, s, u] = [at(a, -t * 0.4), at(b, -t * 0.4), at(b, t), at(a, t)];
		const lay = (points: [V2, number][]) =>
			c.flat(
				points.map(([[px, py], z]): V3 => [px, py, z]),
				skin
			);
		lay([
			[p, out],
			[q, out],
			[s, out],
			[u, out]
		]);
		lay([
			[u, out],
			[s, out],
			[s, -0.1],
			[u, -0.1]
		]);
		lay([
			[p, 0],
			[q, 0],
			[q, out],
			[p, out]
		]);
	}
	box(c, [mid, y - t * 0.6, out / 2], [x1 - x0 + out, t * 0.6, out], skin, 'n');
}

/** A small roof of stone over a window: a bent one, a pointed one or a flat one, on two brackets. */
export function hood(
	c: Clay,
	x: number,
	y: number,
	w: number,
	kind: 'bent' | 'point' | 'flat',
	skin: Skin,
	brackets = false
): void {
	box(c, [x, y, 0.13], [w, 0.34, 0.26], skin, 'n up');
	box(c, [x, y + 0.34, 0.26], [w + 0.35, 0.2, 0.52], skin, 'n');
	if (kind === 'bent')
		c.at(0, 0, 0.08, 0, () =>
			bentGable(c, [x - w / 2 - 0.1, x + w / 2 + 0.1], y + 0.6, w * 0.24, skin, { out: 0.4 })
		);
	if (kind === 'point') {
		const [a, b, rise] = [x - w / 2 - 0.15, x + w / 2 + 0.15, w * 0.28];
		const v = y + 0.54;
		const p: V3[] = [
			[a, v, 0.12],
			[b, v, 0.12],
			[x, v + rise, 0.12]
		];
		c.flat(p, skin, { shade: [0.75, 0.75, 0.75] });
		for (const s of [1, -1]) {
			const far = s > 0 ? b : a;
			const lift = 0.24;
			const q: V3[] = [
				[far, v, 0.48],
				[far, v + lift * 0.6, 0.48],
				[x, v + rise + lift, 0.48],
				[x, v + rise - 0.06, 0.48]
			];
			c.flat(s > 0 ? q : q.reverse(), skin);
			const lid: V3[] = [q[1]!, q[2]!].flatMap(([px, py]): V3[] => [[px, py, 0.48]]);
			const [l, m] = s > 0 ? [q[1]!, q[2]!] : [q[2]!, q[1]!];
			void lid;
			c.flat([l, [l[0], l[1], 0], [m[0], m[1], 0], m], skin);
		}
	}
	if (!c.detail || !brackets) return;
	for (const s of [1, -1]) {
		box(c, [x + s * (w / 2 - 0.16), y - 0.5, 0.17], [0.24, 0.5, 0.34], skin, 'n up');
		box(c, [x + s * (w / 2 - 0.16), y - 0.8, 0.1], [0.18, 0.3, 0.2], skin, 'n up');
	}
}

/** A carved shield with a crown and leaves hanging at both sides. */
export function shield(c: Clay, [x, y, z]: V3, h: number, skin: Skin): void {
	if (!c.detail) {
		box(c, [x, y, z], [h * 0.8, h, h * 0.2], skin, 'n');
		return;
	}
	lump(c, [x, y + h * 0.45, z], [h * 0.32, h * 0.44, h * 0.16], skin, 7);
	lump(c, [x, y + h * 0.92, z], [h * 0.2, h * 0.13, h * 0.14], skin, 6);
	for (const s of [1, -1]) {
		lump(c, [x + s * h * 0.36, y + h * 0.7, z], [h * 0.14, h * 0.16, h * 0.12], skin, 5);
		lump(c, [x + s * h * 0.4, y + h * 0.36, z], [h * 0.12, h * 0.26, h * 0.1], skin, 5);
		limb(
			c,
			[x + s * h * 0.42, y + h * 0.66, z],
			[x + s * h * 0.8, y + h * 0.4, z],
			h * 0.07,
			skin,
			0.8,
			5
		);
	}
}

/** Two seated figures and one that stands between them, on a common block. */
export function trio(c: Clay, [x, y, z]: V3, h: number, skin: Skin, turn = 0): void {
	c.at(x, y, z, turn, () => {
		box(c, [0, 0, 0], [h * 1.1, h * 0.18, h * 0.5], skin);
		figure(c, [0, h * 0.18, 0], h * 0.86, skin);
		for (const s of [1, -1]) seated(c, [s * h * 0.42, h * 0.1, h * 0.04], h * 0.62, skin, s * 0.5);
	});
}

/** Somebody who sits: a lap, a body and a head. */
export function seated(c: Clay, [x, y, z]: V3, h: number, skin: Skin, turn = 0): void {
	c.at(x, y, z, turn, () => {
		if (!c.detail) {
			box(c, [0, 0, 0], [h * 0.4, h * 0.9, h * 0.4], skin);
			return;
		}
		box(c, [0, 0, -h * 0.06], [h * 0.4, h * 0.4, h * 0.3], skin);
		lump(c, [0, h * 0.42, h * 0.1], [h * 0.2, h * 0.12, h * 0.26], skin, 8);
		for (const s of [1, -1]) {
			limb(
				c,
				[s * h * 0.1, h * 0.4, h * 0.3],
				[s * h * 0.12, 0, h * 0.34],
				h * 0.085,
				skin,
				1.2,
				6
			);
			limb(c, [s * h * 0.19, h * 0.74, 0], [s * h * 0.27, h * 0.52, h * 0.1], h * 0.055, skin);
			limb(
				c,
				[s * h * 0.27, h * 0.52, h * 0.1],
				[s * h * 0.12, h * 0.48, h * 0.26],
				h * 0.045,
				skin
			);
		}
		lump(c, [0, h * 0.62, 0], [h * 0.18, h * 0.24, h * 0.13], skin, 8);
		lump(c, [0, h * 0.93, h * 0.02], [h * 0.075, h * 0.1, h * 0.085], skin, 7);
	});
}

export type Shell = {
	/** Half the width along x and along z at the foot, and how much of a corner is cut off. */
	half: V2;
	/** From foot to top: how much of the foot's width is left, and how high. */
	curve: readonly V2[];
	/** Lights of glass along one side. */
	lights: V2;
	glass: Skin;
	iron: Skin;
};

/** A cloister vault of iron and glass: four bent sides that meet in four ribs. */
export function glassDome(c: Clay, { half, curve, lights, glass, iron }: Shell): void {
	const sides = [
		{ turn: 0, w: half[0], d: half[1], n: lights[0] },
		{ turn: Math.PI / 2, w: half[1], d: half[0], n: lights[1] },
		{ turn: Math.PI, w: half[0], d: half[1], n: lights[0] },
		{ turn: -Math.PI / 2, w: half[1], d: half[0], n: lights[1] }
	];
	for (const { turn, w, d, n } of sides)
		c.at(0, 0, 0, turn, () => {
			for (let k = 0; k + 1 < curve.length; k++) {
				const [[q0, y0], [q1, y1]] = [curve[k]!, curve[k + 1]!];
				const at = (s: number, up: 0 | 1, off = 0): V3 => {
					const q = up ? q1 : q0;
					return [s * w * q, up ? y1 : y0, d * q + off];
				};
				pane(c, [at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)], n, glass, iron);
			}
		});
	for (const [i, j] of [
		[1, 1],
		[1, -1],
		[-1, 1],
		[-1, -1]
	] as const)
		for (let k = 0; k + 1 < curve.length; k++) {
			const at = ([q, y]: V2): V3 => [i * half[0] * q, y, j * half[1] * q];
			limb(c, at(curve[k]!), at(curve[k + 1]!), 0.45, iron, 1, c.detail ? 6 : 3);
		}
}

/** One belt of a glass roof. The small bars are the picture on the glass, one window of it for
 * every metre and a half; the strong ones between the bays are iron that stands out. */
function pane(c: Clay, [a, b, p, q]: V3[], n: number, glass: Skin, iron: Skin): void {
	const low = b![0] - a![0];
	const high = p![0] - q![0];
	const up = Math.hypot(q![1] - a![1], q![2] - a![2]);
	const each = low / n;
	const rows = Math.max(Math.round(up / 2.2), 1);
	c.flat([a!, b!, p!, q!], glass, {
		uv: [
			[-low / 2 / each, 0],
			[low / 2 / each, 0],
			[high / 2 / each, rows],
			[-high / 2 / each, rows]
		]
	});
	if (!c.detail) return;
	const lift = 0.1;
	// Upright all the way, so every bar ends at a rib, as glaziers do it.
	for (let i = -n / 2 + 4; i < n / 2; i += 4) {
		const x = i * each;
		const reach = Math.min((low / 2 - Math.abs(x)) / Math.max((low - high) / 2, 1e-6), 1);
		if (reach < 0.05) continue;
		const at = (s: number, t: number): V3 => [
			x + s * 0.09,
			a![1] + (q![1] - a![1]) * t + lift,
			a![2] + (q![2] - a![2]) * t + lift
		];
		c.flat([at(-1, 0), at(1, 0), at(1, reach), at(-1, reach)], iron);
	}
	const t = 0.16 / up;
	const belt = (x: number, k: number): V3 => [
		x,
		a![1] + (q![1] - a![1]) * k + lift,
		a![2] + (q![2] - a![2]) * k + lift
	];
	c.flat([belt(a![0], 0), belt(b![0], 0), belt(b![0], t), belt(a![0], t)], iron);
}

/** A flat roof at height y over a whole house, open over its courts: the first ring is the house. */
export function deck(c: Clay, rings: readonly (readonly V2[])[], y: number, skin: Skin): void {
	const flat = rings.flat();
	const [edge, ...holes] = rings.map((r) => r.map(([x, z]) => new Vector2(x, z)));
	const cuts = ShapeUtils.triangulateShape(edge!, holes).map(([a, b, d]) => {
		const [p, q, r] = [flat[a!]!, flat[b!]!, flat[d!]!];
		const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
		return up > 0 ? [a!, b!, d!] : [a!, d!, b!];
	});
	const points = flat.map(([x, z]): V3 => [x, y, z]);
	c.flat(points, skin, { normals: points.map((): V3 => [0, 1, 0]) }, cuts);
}
