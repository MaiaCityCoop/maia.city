// Skins drawn over a row of rings, smooth to the light: robes, arms and heads of stone people who
// are looked at from two metres away. The men here are nobody: a beard, a cloak and a chair.
import type { Clay, V2, V3 } from '../kit/clay';
import { box, lathe } from '../kit/shapes';
import { dim, type Skin } from '../kit/skins';

const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const across = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

/** The rings run counter-clockwise as seen from the end of the row; `shade` darkens a fold. */
export function loft(
	c: Clay,
	rings: readonly (readonly V3[])[],
	skin: Skin,
	shade: (k: number, i: number) => number = () => 1
): void {
	const n = rings[0]!.length;
	const point = (k: number, i: number) =>
		rings[Math.min(Math.max(k, 0), rings.length - 1)]![(i + n) % n]!;
	const normal = (k: number, i: number) =>
		unit(across(minus(point(k, i + 1), point(k, i - 1)), minus(point(k + 1, i), point(k - 1, i))));
	for (let k = 0; k + 1 < rings.length; k++)
		for (let i = 0; i < n; i++) {
			const at = [
				[k, i],
				[k, i + 1],
				[k + 1, i + 1],
				[k + 1, i]
			] as const;
			c.flat(
				at.map(([a, b]) => point(a, b)),
				skin,
				{ normals: at.map(([a, b]) => normal(a, b)), shade: at.map(([a, b]) => shade(a, b % n)) }
			);
		}
}

/** A limb through several points, each with its own thickness. */
export function tube(c: Clay, path: readonly V3[], thick: readonly number[], skin: Skin, n = 8) {
	const rings = path.map((p, k): V3[] => {
		const along = unit(minus(path[Math.min(k + 1, path.length - 1)]!, path[Math.max(k - 1, 0)]!));
		const x = unit(across(Math.abs(along[1]) > 0.85 ? [0, 0, 1] : [0, 1, 0], along));
		const y = across(along, x);
		return Array.from({ length: n }, (_, i): V3 => {
			const a = (i / n) * Math.PI * 2;
			const [u, v] = [Math.cos(a) * thick[k]!, Math.sin(a) * thick[k]!];
			return [p[0] + x[0] * u + y[0] * v, p[1] + x[1] * u + y[1] * v, p[2] + x[2] * u + y[2] * v];
		});
	});
	loft(c, rings, skin);
}

/** The cloak of a man who sits, for one metre of height, from the hem over the knees and the lap to
 * the neck: height, how far forward, half width, half depth, how far the cut leans back, folds. */
const CLOAK: readonly (readonly [number, number, number, number, number, number])[] = [
	[0.02, 0.27, 0.17, 0.085, 0, 0.16],
	[0.1, 0.262, 0.158, 0.08, 0, 0.15],
	[0.24, 0.258, 0.155, 0.078, 0.1, 0.12],
	[0.35, 0.25, 0.165, 0.08, 0.55, 0.07],
	[0.4, 0.17, 0.172, 0.078, 1.25, 0.05],
	[0.41, 0.05, 0.175, 0.085, 1.4, 0.05],
	[0.46, -0.05, 0.165, 0.1, 0.8, 0.06],
	[0.56, -0.085, 0.145, 0.09, 0.1, 0.07],
	[0.68, -0.085, 0.16, 0.092, 0, 0.05],
	[0.765, -0.09, 0.172, 0.075, 0, 0.02],
	[0.815, -0.09, 0.115, 0.058, 0, 0],
	[0.85, -0.085, 0.045, 0.045, 0, 0],
	[0.89, -0.08, 0.04, 0.04, 0, 0]
];

function cloak(c: Clay, skin: Skin): void {
	const n = 26;
	const fold = (k: number, i: number) =>
		Math.sin((i / n) * Math.PI * 2 * 7 + CLOAK[k]![0] * 5 + Math.sin(i * 2.4) * 0.7);
	const rings = CLOAK.map(([y, z, w, d, back, deep], k) =>
		Array.from({ length: n }, (_, i): V3 => {
			const a = -(i / n) * Math.PI * 2;
			const q = 1 + deep * fold(k, i);
			const x = Math.cos(a) * w * q;
			// Between the knees the cloth sags.
			const sag = k < 6 && a < 0 && Math.sin(a) > 0 ? 1 - 0.42 * Math.exp(-((x / 0.055) ** 2)) : 1;
			const v = Math.sin(a) * d * q * sag;
			return [x, y + Math.sin(back) * v, z + Math.cos(back) * v];
		})
	);
	loft(c, rings, skin, (k, i) => 0.86 + 0.14 * Math.min(1, 1 + fold(k, i) * CLOAK[k]![5] * 7));
}

const HEAD: V2[] = [
	[0.03, -0.085],
	[0.05, -0.055],
	[0.058, 0],
	[0.057, 0.035],
	[0.044, 0.066],
	[0.02, 0.082],
	[0, 0.085]
];

function head(c: Clay, skin: Skin): void {
	const ball = (at: V3, size: V3, s: Skin) =>
		c.at(
			at[0],
			at[1],
			at[2],
			0,
			() =>
				lathe(
					c,
					[-1, -0.75, -0.3, 0.3, 0.75, 1].map((v): V2 => [Math.sqrt(1 - v * v), v]),
					s,
					{ sides: 9 }
				),
			size
		);
	c.at(0, 0.925, -0.07, 0, () => {
		lathe(c, HEAD, skin, { sides: 12 });
		// Hair in a thick cap, a nose and a full beard.
		ball([0, 0.028, -0.014], [0.066, 0.064, 0.06], dim(skin, 0.94));
		ball([0, -0.012, 0.058], [0.009, 0.02, 0.012], skin);
		ball([0, -0.062, 0.036], [0.042, 0.052, 0.03], dim(skin, 0.94));
	});
}

/** An old Greek of limestone on a chair with a back, `h` metres high, looking along z. `kind` says
 * what he holds: 0 a roll, 1 a tablet on his knee, 2 a staff, 3 his chin. */
export function thinker(c: Clay, [x, y, z]: V3, h: number, skin: Skin, kind: 0 | 1 | 2 | 3): void {
	const s = kind % 2 ? 1 : -1;
	const make = () => {
		if (!c.detail) {
			box(c, [0, 0.37, -0.09], [0.3, 0.55, 0.2], skin, 'n down');
			box(c, [0, 0, 0.08], [0.36, 0.42, 0.44], skin, 'n down');
			return;
		}
		box(c, [0, 0, -0.08], [0.4, 0.37, 0.36], dim(skin, 0.92));
		box(c, [0, 0.37, -0.23], [0.4, 0.34, 0.06], dim(skin, 0.92));
		cloak(c, skin);
		head(c, skin);
		for (const q of [1, -1]) {
			tube(
				c,
				[
					[q * 0.075, 0.02, 0.3],
					[q * 0.08, 0.025, 0.4]
				],
				[0.035, 0.022],
				skin,
				7
			);
			box(c, [q * 0.18, 0.37, -0.02], [0.05, 0.13, 0.22], dim(skin, 0.92));
		}
		// The end of the cloak over one shoulder, down across the breast into the lap.
		tube(
			c,
			[
				[s * 0.13, 0.79, -0.1],
				[s * 0.09, 0.72, 0.0],
				[s * -0.02, 0.58, 0.02],
				[s * -0.12, 0.47, 0.02]
			],
			[0.03, 0.045, 0.05, 0.03],
			skin
		);
		arms(c, skin, kind, s);
	};
	c.at(x, y, z, 0, make, h);
}

function arms(c: Clay, skin: Skin, kind: number, s: number): void {
	const arm = (q: number, elbow: V3, hand: V3) => {
		const [a, b] = [[q * 0.165, 0.755, -0.09] as V3, elbow];
		tube(
			c,
			[a, [(a[0] + b[0]) / 2 + q * 0.012, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b, hand],
			[0.05, 0.052, 0.042, 0.024],
			skin
		);
		tube(
			c,
			[hand, [hand[0] - q * 0.02, hand[1] + 0.004, hand[2] + 0.045]],
			[0.026, 0.017],
			skin,
			6
		);
	};
	arm(-s, [-s * 0.215, 0.53, -0.03], [-s * 0.13, 0.475, 0.16]);
	if (kind === 3) arm(s, [s * 0.15, 0.52, 0.07], [s * 0.045, 0.8, 0.03]);
	else if (kind === 2) arm(s, [s * 0.24, 0.6, 0.0], [s * 0.24, 0.66, 0.17]);
	else arm(s, [s * 0.215, 0.54, -0.02], [s * 0.09, 0.53, 0.17]);
	if (kind === 0)
		tube(
			c,
			[
				[-0.02, 0.5, 0.2],
				[0.17, 0.53, 0.22]
			],
			[0.024, 0.024],
			skin,
			8
		);
	if (kind === 1) box(c, [0.03, 0.478, 0.12], [0.24, 0.03, 0.17], dim(skin, 0.95), 'none');
	if (kind === 2)
		tube(
			c,
			[
				[s * 0.24, 0, 0.19],
				[s * 0.24, 1, 0.19]
			],
			[0.012, 0.012],
			skin,
			6
		);
}
