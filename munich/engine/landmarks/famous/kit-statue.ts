// Figures in marble: draped people for niches and gables, half figures for a relief, and palm leaves for
// the corners of a roof. They stand for the real ones by outline and posture; they are nobody.
import type { Clay, V2, V3 } from '../kit/clay';
import { limb } from '../kit/ornament';
import { box, lathe } from '../kit/shapes';
import type { Skin } from '../kit/skins';

/** Cuts through a standing body from the ground up, for one metre of height: how high, half its
 * width, half its depth, and how far it swings to the side and forward. */
const STANDING: readonly (readonly [number, number, number, number, number])[] = [
	[0, 0.135, 0.105, 0, 0],
	[0.1, 0.125, 0.1, 0, 0.005],
	[0.28, 0.115, 0.095, 0.01, 0.012],
	[0.42, 0.12, 0.095, 0.02, 0.008],
	[0.52, 0.118, 0.088, 0.018, 0],
	[0.62, 0.098, 0.075, 0.006, 0.002],
	[0.72, 0.125, 0.082, -0.006, 0.006],
	[0.79, 0.135, 0.07, -0.01, 0],
	[0.835, 0.075, 0.05, -0.008, 0],
	[0.86, 0.038, 0.038, -0.006, 0.006]
];
const HEAD: V2[] = [
	[0, 0.845],
	[0.045, 0.87],
	[0.056, 0.915],
	[0.052, 0.955],
	[0.03, 0.99],
	[0, 1]
];

export type Pose = {
	/** Which way it turns, and which leg carries it. */
	turn?: number;
	lean?: 1 | -1;
	/** 0 both arms down, 1 one hand at the breast, 2 one arm raised with a staff. */
	arms?: 0 | 1 | 2;
	/** Half of it is in the wall. */
	relief?: boolean;
	/** Wider or thinner than usual. */
	stout?: number;
	/** Seen from a few steps away: it gets hair, a nose and perhaps a beard. */
	fine?: boolean;
};

/** A draped figure `h` metres high. */
export function statue(c: Clay, [x, y, z]: V3, h: number, skin: Skin, pose: Pose = {}): void {
	const { turn = 0, lean = 1, arms = 1, relief = false, stout = 1, fine = false } = pose;
	c.at(x, y, z, turn, () => {
		if (!c.detail) {
			box(c, [0, 0, 0], [h * 0.26, h * 0.84, h * 0.17], skin);
			return;
		}
		body(c, h, stout, lean, relief, skin);
		c.at(-0.008 * h * lean, 0, 0.008 * h, 0.35 * lean, () => {
			turned(c, HEAD, h, skin, relief ? { sides: 5, from: 0, to: Math.PI } : { sides: 8 });
			if (fine) face(c, h, arms > 0, skin);
		});
		if (!relief) cloak(c, h, lean, fine, skin);
		limbs(c, h, lean, arms, skin);
	});
}

const BEARD: V2[] = [
	[0, -0.05],
	[0.02, -0.036],
	[0.036, -0.006],
	[0.034, 0.018],
	[0.016, 0.03]
];

type Round = { sides: number; from?: number; to?: number };
const turned = (c: Clay, line: readonly V2[], h: number, skin: Skin, how: Round): void =>
	lathe(
		c,
		line.map(([r, t]): V2 => [r * h, t * h]),
		skin,
		how
	);

/** What makes an egg a head from a few steps away: hair, brow, nose, and a beard on some. It is
 * nobody's face. */
function face(c: Clay, h: number, beard: boolean, skin: Skin): void {
	const back: V2[] = [
		[0.04, 0.862],
		[0.063, 0.885],
		[0.066, 0.935],
		[0.058, 0.975],
		[0.034, 1.004],
		[0, 1.012]
	];
	const half = Math.PI;
	turned(c, back, h, skin, { sides: 8, from: half * 0.96, to: half * 2.04 });
	turned(c, back.slice(3), h, skin, { sides: 6, from: 0, to: half });
	if (beard)
		c.at(0, 0.876 * h, 0.03 * h, 0, () =>
			turned(c, BEARD, h, skin, { sides: 6, from: half * 0.08, to: half * 0.92 })
		);
	const at = (x: number, y: number, z: number): V3 => [x * h, y * h, z * h];
	const [root, tip] = [at(0, 0.944, 0.053), at(0, 0.91, 0.073)];
	for (const s of [1, -1]) {
		const side = [root, at(s * 0.013, 0.908, 0.052), tip];
		c.flat(s > 0 ? side.reverse() : side, skin, { shade: [1, 0.8, 1] });
		// Eyes lie in shade under the brow.
		const eye = [
			at(s * 0.012, 0.93, 0.0565),
			at(s * 0.034, 0.93, 0.0485),
			at(s * 0.034, 0.94, 0.0465),
			at(s * 0.012, 0.942, 0.0545)
		];
		c.flat(s > 0 ? eye : eye.reverse(), skin, { shade: [0.55, 0.6, 0.5, 0.45] });
	}
}

/** The robe: an oval whose edge runs in and out, so that it falls in folds. */
function body(c: Clay, h: number, stout: number, lean: number, relief: boolean, skin: Skin): void {
	const n = relief ? 8 : 16;
	const sweep = relief ? Math.PI : Math.PI * 2;
	const point = (k: number, i: number): V3 => {
		const [y, w, d, sx, sz] = STANDING[k]!;
		// The folds end below the shoulders, and wander a little sideways as they fall.
		const fold = i % 2 ? 1 - 0.17 * Math.max(1 - y * 1.25, 0.12) : 1.04;
		const a = (i / n) * sweep + 0.12 * Math.sin(y * 7) * (relief ? 0 : 1);
		return [
			(Math.cos(a) * w * fold * stout + sx * lean) * h,
			y * h,
			(Math.sin(a) * d * fold * stout + sz) * h
		];
	};
	// Cloth is round: the light runs over it without a step from one cut to the next.
	const facing = (k: number, i: number): V3 => {
		const [a, b] = [point(k, i + 1), point(k, i - 1)];
		const [p, q] = [point(Math.min(k + 1, STANDING.length - 1), i), point(Math.max(k - 1, 0), i)];
		const [u, v] = [
			[p[0] - q[0], p[1] - q[1], p[2] - q[2]],
			[a[0] - b[0], a[1] - b[1], a[2] - b[2]]
		] as [V3, V3];
		const out: V3 = [
			u[1] * v[2] - u[2] * v[1],
			u[2] * v[0] - u[0] * v[2],
			u[0] * v[1] - u[1] * v[0]
		];
		const long = Math.hypot(...out) || 1;
		return [out[0] / long, out[1] / long, out[2] / long];
	};
	for (let k = 0; k + 1 < STANDING.length; k++)
		for (let i = 0; i < n; i++) {
			const j = i + 1;
			const [s, t] = [i % 2 ? 0.66 : 1, j % 2 ? 0.66 : 1];
			c.flat([point(k, j), point(k, i), point(k + 1, i), point(k + 1, j)], skin, {
				shade: [t, s, s, t],
				normals: [facing(k, j), facing(k, i), facing(k + 1, i), facing(k + 1, j)]
			});
		}
}

function limbs(c: Clay, h: number, lean: number, arms: number, skin: Skin): void {
	const at = (x: number, y: number, z: number): V3 => [x * h * lean, y * h, z * h];
	const arm = (shoulder: V3, elbow: V3, hand: V3) => {
		limb(c, shoulder, elbow, 0.036 * h, skin, 0.85, 6);
		limb(c, elbow, hand, 0.031 * h, skin, 0.75, 6);
	};
	arm(at(-0.135, 0.775, 0), at(-0.17, 0.6, 0.01), at(-0.15, 0.45, 0.06));
	if (arms === 2) {
		arm(at(0.13, 0.775, 0), at(0.22, 0.72, 0.05), at(0.25, 0.86, 0.08));
		limb(c, at(0.25, 0, 0.08), at(0.25, 1.08, 0.08), 0.013 * h, skin, 1, 5);
	} else if (arms === 1) arm(at(0.13, 0.775, 0), at(0.165, 0.6, 0.03), at(0.03, 0.66, 0.115));
	else arm(at(0.13, 0.775, 0), at(0.17, 0.6, 0), at(0.17, 0.44, 0.03));
}

/** The cloak: a gathered band of cloth from one shoulder across the breast to the other hip, close
 * to the body all the way. */
function cloak(c: Clay, h: number, lean: number, fine: boolean, skin: Skin): void {
	const spot = (t: number, across: number): V3 => {
		const y = 0.83 - 0.33 * t + across * (0.02 + 0.045 * t);
		const k = Math.max(STANDING.findIndex((row) => row[0] > y) - 1, 0);
		const [low, high] = [STANDING[k]!, STANDING[k + 1]!];
		const q = Math.min((y - low[0]) / (high[0] - low[0]), 1);
		const mix = (n: 1 | 2): number => low[n] + (high[n] - low[n]) * q;
		const a = 0.75 + 2.1 * t;
		const off = 0.012 + 0.008 * (1 - across * across);
		return [
			Math.cos(a) * (mix(1) + off) * h * lean,
			y * h,
			(Math.sin(a) * (mix(2) + off) + 0.006) * h
		];
	};
	const rows = fine ? [-1, -0.45, 0, 0.45, 1] : [-1, 0, 1];
	const n = fine ? 7 : 3;
	for (let i = 0; i < n; i++)
		for (let r = 0; r + 1 < rows.length; r++) {
			const [a, b] = [rows[r]!, rows[r + 1]!];
			const cloth = [spot(i / n, a), spot(i / n, b), spot((i + 1) / n, b), spot((i + 1) / n, a)];
			const [s, t] = r % 2 ? [1, 0.62] : [0.62, 1];
			c.flat(lean > 0 ? cloth : cloth.reverse(), skin, {
				shade: [s, t, t, s]
			});
		}
}

/** Somebody who sits, looking along z. */
export function seated(c: Clay, [x, y, z]: V3, h: number, skin: Skin, turn = 0): void {
	c.at(x, y, z, turn, () => {
		if (!c.detail) {
			box(c, [0, 0, 0], [h * 0.4, h * 0.9, h * 0.4], skin);
			return;
		}
		box(c, [0, 0, -0.04 * h], [0.36 * h, 0.36 * h, 0.3 * h], skin);
		for (const s of [1, -1]) {
			limb(
				c,
				[s * 0.08 * h, 0.42 * h, 0],
				[s * 0.1 * h, 0.4 * h, 0.24 * h],
				0.075 * h,
				skin,
				0.9,
				7
			);
			limb(c, [s * 0.1 * h, 0.42 * h, 0.24 * h], [s * 0.1 * h, 0, 0.2 * h], 0.07 * h, skin, 1, 7);
		}
		c.at(0, 0.38 * h, 0, 0, () => {
			lathe(
				c,
				[
					[0.14, 0],
					[0.11, 0.18],
					[0.15, 0.34],
					[0.13, 0.41],
					[0.04, 0.46]
				].map(([r, t]): V2 => [r! * h, t! * h]),
				skin,
				{ sides: 10 }
			);
			lathe(
				c,
				HEAD.map(([r, t]): V2 => [r * 1.1 * h, (t - 0.41) * h]),
				skin,
				{ sides: 8 }
			);
		});
		limb(c, [0.15 * h, 0.76 * h, 0], [0.22 * h, 0.56 * h, 0.06 * h], 0.038 * h, skin, 0.9, 6);
		limb(c, [0.22 * h, 0.56 * h, 0.06 * h], [0.16 * h, 0.5 * h, 0.22 * h], 0.034 * h, skin, 0.8, 6);
		limb(c, [-0.15 * h, 0.76 * h, 0], [-0.24 * h, 0.6 * h, 0.04 * h], 0.038 * h, skin, 0.9, 6);
		limb(
			c,
			[-0.24 * h, 0.6 * h, 0.04 * h],
			[-0.22 * h, 0.8 * h, 0.14 * h],
			0.034 * h,
			skin,
			0.8,
			6
		);
	});
}

/** Somebody who lies in the corner of a gable, the head towards its middle; `s` says which side. */
export function lying(c: Clay, [x, y, z]: V3, h: number, s: 1 | -1, skin: Skin): void {
	c.at(x, y, z, 0, () => {
		if (!c.detail) {
			box(c, [0, 0, 0], [h * 1.2, h * 0.34, h * 0.4], skin);
			return;
		}
		const at = (a: number, b: number, d: number): V3 => [a * h * s, b * h, d * h];
		limb(c, at(-0.32, 0.42, 0.04), at(-0.02, 0.14, 0.06), 0.13 * h, skin, 0.95, 8);
		limb(c, at(-0.02, 0.14, 0.06), at(0.3, 0.26, 0.1), 0.095 * h, skin, 0.8, 7);
		limb(c, at(0.3, 0.26, 0.1), at(0.56, 0.06, 0.08), 0.07 * h, skin, 0.7, 7);
		limb(c, at(-0.02, 0.12, 0), at(0.62, 0.05, -0.02), 0.085 * h, skin, 0.6, 7);
		limb(c, at(-0.4, 0.4, 0.1), at(-0.46, 0.03, 0.14), 0.04 * h, skin, 0.9, 6);
		limb(c, at(-0.26, 0.42, 0.14), at(0.04, 0.3, 0.2), 0.036 * h, skin, 0.9, 6);
		c.at(-0.4 * h * s, -0.33 * h, 0.04 * h, 0, () =>
			lathe(
				c,
				HEAD.map(([r, t]): V2 => [r * 1.1 * h, t * h]),
				skin,
				{ sides: 8 }
			)
		);
	});
}

/** A palm leaf of marble, upright on a gable's corner: seven fingers spread like a fan. */
export function palmette(c: Clay, [x, y, z]: V3, h: number, skin: Skin, turn = 0): void {
	c.at(x, y, z, turn, () => {
		box(c, [0, 0, 0], [h * 0.42, h * 0.2, h * 0.22], skin);
		const fingers = c.detail ? 7 : 3;
		for (let i = 0; i < fingers; i++) {
			const a = ((i / (fingers - 1)) * 2 - 1) * 1.25;
			const l = h * (0.84 - 0.2 * Math.abs(a));
			const [ux, uy] = [Math.sin(a), Math.cos(a)];
			const w = c.detail ? h * 0.095 : h * 0.2;
			const at = (t: number, s: number, d: number): V3 => [
				ux * l * t + uy * w * s,
				h * 0.16 + uy * l * t - ux * w * s,
				d
			];
			for (const f of [1, -1]) {
				const d = f * h * 0.05;
				const edge = [
					at(0, -0.4, d),
					at(0, 0.4, d),
					at(0.8, 1, d),
					at(1, 0, d * 1.6),
					at(0.8, -1, d)
				];
				c.flat(f > 0 ? edge : edge.reverse(), skin, { shade: [0.7, 0.7, 1, 1, 1] });
			}
		}
	});
}
