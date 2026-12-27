// Bronzes of the years around 1600: Virtues lying on a gable, the Virgin with her child. Seen from
// the pavement they are a few metres away, so they have limbs, folds and a turned head.
import { Matrix4 } from 'three';
import type { Clay, V2, V3 } from '../kit/clay';
import { lathe } from '../kit/shapes';
import { dim, GOLD, type Skin } from '../kit/skins';

/** A round mass of metal, smoother than the lump of the kit because one stands beside it. */
function lump(c: Clay, [x, y, z]: V3, size: V3, skin: Skin, sides = 9): void {
	const half = [-1, -0.88, -0.5, 0, 0.5, 0.88, 1].map((s): V2 => [Math.sqrt(1 - s * s), s]);
	c.at(x, y, z, 0, () => lathe(c, half, skin, { sides }), size);
}

const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const over = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const one = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

/** A bar between two points that shines like something round and ends round, not like a pencil. */
function limb(c: Clay, a: V3, b: V3, r: number, s: Skin, thin = 0.8, sides = 5): void {
	const y = one(less(b, a));
	const x = one(over(Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y));
	const z = over(x, y);
	const out = (i: number): V3 => {
		const [u, v] = [Math.cos((i / sides) * Math.PI * 2), Math.sin((i / sides) * Math.PI * 2)];
		return [x[0] * u + z[0] * v, x[1] * u + z[1] * v, x[2] * u + z[2] * v];
	};
	const at = (p: V3, n: V3, k: number): V3 => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
	for (let i = 0; i < sides; i++) {
		const [p, q] = [out(i), out(i + 1)];
		c.flat([at(a, q, r), at(a, p, r), at(b, p, r * thin), at(b, q, r * thin)], s, {
			normals: [q, p, p, q]
		});
		if (thin > 0.3)
			c.flat([at(b, q, r * thin), at(b, p, r * thin), at(b, y, r * thin * 0.6)], s, {
				normals: [q, p, y]
			});
	}
}

/** Runs a bar through several points, a little thinner at each. */
function chain(c: Clay, points: readonly V3[], r: number, skin: Skin, thin = 0.86): void {
	for (let i = 0; i + 1 < points.length; i++)
		limb(c, points[i]!, points[i + 1]!, r * thin ** i, skin, thin, 6);
}

/** A Virtue lying on a sloping gable: her head towards -x, her feet towards +x, `l` metres long. */
export function lying(c: Clay, at: V3, l: number, tilt: number, flip: boolean, s: Skin): void {
	const make = () => {
		if (!c.detail) {
			limb(c, [-0.3, 0.45, 0], [0.5, 0.1, 0], 0.13, s, 0.5, 4);
			return;
		}
		lump(c, [0, 0.16, 0], [0.15, 0.13, 0.13], s);
		chain(
			c,
			[
				[0.02, 0.17, 0.05],
				[0.3, 0.27, 0.08],
				[0.62, 0.05, 0.06]
			],
			0.09,
			s,
			0.74
		);
		chain(
			c,
			[
				[0.02, 0.14, -0.02],
				[0.34, 0.13, 0.02],
				[0.68, 0.02, 0.1]
			],
			0.095,
			s,
			0.74
		);
		// The cloth between the legs.
		lump(c, [0.22, 0.12, 0.02], [0.27, 0.1, 0.11], dim(s, 0.86), 7);
		limb(c, [0, 0.16, 0], [-0.17, 0.42, 0.01], 0.1, s, 1.05, 7);
		lump(c, [-0.18, 0.44, 0.01], [0.1, 0.09, 0.12], s, 7);
		limb(c, [-0.19, 0.48, 0.01], [-0.21, 0.57, 0.02], 0.035, s, 0.95, 6);
		lump(c, [-0.215, 0.62, 0.03], [0.055, 0.07, 0.06], s, 8);
		lump(c, [-0.235, 0.645, 0.01], [0.05, 0.05, 0.055], dim(s, 0.8), 7);
		chain(
			c,
			[
				[-0.2, 0.45, -0.08],
				[-0.36, 0.28, -0.03],
				[-0.42, 0.06, 0.03]
			],
			0.04,
			s
		);
		chain(
			c,
			[
				[-0.15, 0.45, 0.11],
				[0.02, 0.35, 0.18],
				[0.14, 0.48, 0.16]
			],
			0.04,
			s
		);
		limb(c, [0.1, 0.3, 0.17], [0.22, 0.82, 0.14], 0.012, s, 1, 4);
	};
	const turn = () => c.at(0, 0, 0, 0, make, [flip ? -l : l, l, l]);
	c.at(at[0], at[1], at[2], 0, () => (tilt ? tipped(c, flip ? -tilt : tilt, turn) : turn()));
}

/** Tips a frame in the plane of the wall by `a` radians, clockwise. */
function tipped(c: Clay, a: number, make: () => void): void {
	c.within(new Matrix4().makeRotationZ(-a), make);
}

/** The child sits on her left arm and lifts a hand. */
function child(c: Clay, s: Skin): void {
	lump(c, [0.17, 0.66, 0.09], [0.055, 0.09, 0.055], s, 7);
	lump(c, [0.17, 0.78, 0.1], [0.04, 0.045, 0.042], s, 7);
	limb(c, [0.2, 0.7, 0.12], [0.25, 0.8, 0.16], 0.016, s);
	limb(c, [0.16, 0.6, 0.12], [0.13, 0.5, 0.17], 0.024, s);
}

/** The Virgin crowned, on the crescent, with her child on one arm and the sceptre in the other. */
export function virgin(c: Clay, at: V3, h: number, s: Skin): void {
	const turned = (rows: readonly V2[], sides: number, metal: Skin) =>
		lathe(c, rows, metal, { sides });
	c.at(
		at[0],
		at[1],
		at[2],
		0,
		() => {
			const robe: V2[] = [
				[0.19, 0],
				[0.2, 0.04],
				[0.145, 0.26],
				[0.125, 0.44],
				[0.105, 0.56],
				[0.13, 0.68],
				[0.125, 0.75],
				[0.045, 0.81],
				[0.035, 0.84]
			];
			turned(robe, c.detail ? 11 : 5, s);
			if (!c.detail) return;
			for (let i = 0; i < 7; i++) {
				const a = 0.35 + (i / 6) * 2.45;
				const [x, z] = [Math.cos(a), Math.sin(a)];
				limb(c, [x * 0.19, 0, z * 0.19], [x * 0.1, 0.52, z * 0.1], 0.03, dim(s, 0.9), 0.4, 4);
			}
			lump(c, [0, 0.885, 0.01], [0.055, 0.065, 0.06], s, 9);
			lump(c, [0, 0.88, -0.025], [0.075, 0.09, 0.06], dim(s, 0.85), 8);
			turned(
				[
					[0.052, 0.93],
					[0.058, 0.95],
					[0.085, 1],
					[0.07, 1]
				],
				9,
				GOLD
			);
			child(c, s);
			chain(
				c,
				[
					[0.12, 0.73, 0],
					[0.2, 0.57, 0.02],
					[0.13, 0.58, 0.14]
				],
				0.042,
				s
			);
			chain(
				c,
				[
					[-0.12, 0.73, 0],
					[-0.2, 0.58, 0.04],
					[-0.2, 0.64, 0.16]
				],
				0.042,
				s
			);
			limb(c, [-0.19, 0.5, 0.15], [-0.23, 0.98, 0.17], 0.012, GOLD, 1, 5);
			for (const k of [-1, 1])
				chain(
					c,
					[
						[0, -0.03, 0.17],
						[k * 0.16, 0, 0.17],
						[k * 0.26, 0.08, 0.14]
					],
					0.035,
					GOLD,
					0.55
				);
		},
		h
	);
}
