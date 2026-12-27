// The bronze lions of 1594-1613 beside the portals of the Residenz, about as tall as a man. They
// stand at eye level and everybody strokes them, so one is modelled as a body: a trunk that swells
// from the haunches to the chest, two straight forelegs, a muzzle, and a mane of flat locks that
// lie over each other like tiles. In a frame where 1 is its height and z looks at the visitor.
import type { Clay, V2, V3 } from '../kit/clay';
import { colour, type RGB, type Skin, skin } from '../kit/skins';

/** Bronze in the open: brown, green where rain stands, dark where it never comes, gold if worn. */
const HOLLOW = colour(0x3e3828);
const RAIN = colour(0x6c7a62);
const WORN = colour(0x9c8150);

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];

/** The metal where it looks towards `n`, `worn` from 0 to 1 by hands. */
function metal(s: Skin, n: V3, worn = 0): Skin {
	const green = mix(s.tint, RAIN, Math.max(n[1], 0) * 0.55);
	return { ...s, tint: mix(mix(green, HOLLOW, Math.max(-n[1], 0) * 0.6), WORN, worn * 0.7) };
}

type Ring = { at: V3; r: V2; worn?: number };

/** A skin over a row of oval rings, smooth all round; the rings stand across the way they follow. */
function body(c: Clay, rings: readonly Ring[], s: Skin, sides = 14): void {
	const grid = rings.map(({ at, r }, i) => {
		const [p, q] = [rings[Math.max(i - 1, 0)]!.at, rings[Math.min(i + 1, rings.length - 1)]!.at];
		const way = unit(add(q, p, -1));
		const x: V3 = [1, 0, 0];
		const y = unit(cross(way, x));
		return Array.from({ length: sides }, (_, k): V3 => {
			const a = (k / sides) * Math.PI * 2;
			return add(add(at, x, Math.cos(a) * r[0]), y, Math.sin(a) * r[1]);
		});
	});
	const on = (i: number, k: number): V3 =>
		grid[Math.min(Math.max(i, 0), grid.length - 1)]![(k + sides) % sides]!;
	const normal = (i: number, k: number): V3 => {
		const n = unit(cross(add(on(i, k + 1), on(i, k - 1), -1), add(on(i + 1, k), on(i - 1, k), -1)));
		const out = add(on(i, k), rings[i]!.at, -1);
		return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [-n[0], -n[1], -n[2]] : n;
	};
	for (let i = 0; i + 1 < grid.length; i++)
		for (let k = 0; k < sides; k++) {
			const at: V2[] = [
				[i, k],
				[i, k + 1],
				[i + 1, k + 1],
				[i + 1, k]
			];
			const n = at.map(([u, v]) => normal(u, v));
			const p = at.map(([u, v]) => on(u, v));
			const face = cross(add(p[1]!, p[0]!, -1), add(p[2]!, p[0]!, -1));
			const flip = face[0] * n[0]![0] + face[1] * n[0]![1] + face[2] * n[0]![2] < 0;
			const tone = metal(s, unit(add(n[0]!, n[2]!)), rings[i]!.worn ?? 0);
			c.flat(flip ? p.reverse() : p, tone, { normals: flip ? n.reverse() : n });
		}
}

/** A round mass, for what is as wide as it is long; it shines like an egg even with few corners. */
function mass(c: Clay, [x, y, z]: V3, size: V3, s: Skin, sides = 9): void {
	const steps = sides > 8 ? 6 : 4;
	const on = (i: number, k: number): V3 => {
		const [t, a] = [(i / steps - 0.5) * Math.PI, (k / sides) * Math.PI * 2];
		return [Math.cos(t) * Math.cos(a), Math.sin(t), Math.cos(t) * Math.sin(a)];
	};
	for (let i = 0; i < steps; i++)
		for (let k = 0; k < sides; k++) {
			const all = [on(i, k + 1), on(i, k), on(i + 1, k), on(i + 1, k + 1)];
			const round = i === 0 ? all.slice(1) : i === steps - 1 ? all.slice(0, 3) : all;
			c.flat(
				round.map((p): V3 => [x + p[0] * size[0], y + p[1] * size[1], z + p[2] * size[2]]),
				s,
				{ normals: round.map((p) => unit([p[0] / size[0], p[1] / size[1], p[2] / size[2]])) }
			);
		}
}

/** One flat lock: from its root it swells, bends to one side and ends in a point, with a ridge. */
function lock(c: Clay, root: V3, down: V3, out: V3, [l, w]: V2, bend: number, s: Skin): void {
	const side = unit(cross(down, out));
	const at = (t: number, u: number, high: number): V3 =>
		add(add(add(root, down, t * l), side, u * w + bend * Math.sin(t * 3) * w), out, high * w);
	const rows = [
		[at(0, -0.5, 0.1), at(0, 0, 0.35), at(0, 0.5, 0.1)],
		[at(0.55, -0.58, 0.12), at(0.55, 0, 0.5), at(0.55, 0.58, 0.12)]
	] as const;
	const tip = at(1, bend * 0.8, 0.22);
	for (const k of [0, 1] as const) {
		const [a, b, d, e] = [rows[0][k]!, rows[0][k + 1]!, rows[1][k + 1]!, rows[1][k]!];
		const lean = k ? 0.05 : 0;
		c.flat([b, d, e, a], metal(s, add(out, down, lean)), { shade: [0.75, 1.1, 0.8, 0.4] });
		c.flat([d, tip, e], metal(s, out, 0.1), { shade: [1.2, 1.2, 0.8] });
	}
}

/** The mane: rows of locks from the face outwards and down over shoulders and chest. */
function mane(c: Clay, s: Skin): void {
	body(
		c,
		[
			{ at: [0, 0.5, -0.02], r: [0.1, 0.1] },
			{ at: [0, 0.58, 0.01], r: [0.165, 0.15] },
			{ at: [0, 0.7, 0.01], r: [0.175, 0.145] },
			{ at: [0, 0.82, 0.01], r: [0.15, 0.13] },
			{ at: [0, 0.92, 0.01], r: [0.1, 0.09] },
			{ at: [0, 0.965, 0.01], r: [0.02, 0.02] }
		],
		{ ...s, tint: mix(s.tint, HOLLOW, 0.75) },
		12
	);
	// From the outermost row to the one around the face, so that each covers the roots before it.
	// They lie on an egg around the head: outwards from the face, and down where they can.
	for (let row = 4; row >= 0; row--) {
		const far = 0.68 + row * 0.33;
		const n = [12, 15, 17, 17, 15][row]!;
		for (let i = 0; i < n; i++) {
			const a = -Math.PI / 2 + ((i + (row % 2) * 0.5 + 0.25) / n) * Math.PI * 2;
			const [x, y] = [Math.cos(a), Math.sin(a)];
			const [u, v] = [Math.sin(far), Math.cos(far)];
			const root: V3 = [x * u * 0.163, 0.79 + y * u * 0.158, 0.012 + v * 0.15];
			const out = unit([(x * u) / 0.163, (y * u) / 0.158, v / 0.15]);
			const way: V3 = [x * v, y * v - 0.75, -u * 0.9];
			const off = way[0] * out[0] + way[1] * out[1] + way[2] * out[2];
			const down = unit(add(unit(add(way, out, -off)), out, 0.1));
			lock(c, root, down, out, [0.12, 0.064], (i % 2 ? 0.28 : -0.28) * (x < 0 ? -1 : 1), s);
		}
	}
	for (let row = 4; row >= 0; row--) {
		const n = 7 - (row % 2) - (row > 2 ? 1 : 0);
		for (let i = 0; i < n; i++) {
			const a = ((i + 0.5) / n - 0.5) * (2.5 - row * 0.25);
			const wide = 0.172 + Math.sin(row) * 0.012;
			const root: V3 = [Math.sin(a) * wide, 0.68 - row * 0.055, 0.02 + Math.cos(a) * 0.15];
			const out = unit([Math.sin(a), 0.1, Math.cos(a)]);
			lock(c, root, [0, -1, 0.04], out, [0.115, 0.058], i % 2 ? 0.3 : -0.3, s);
		}
	}
}

/** Its head, seen from the front: brow, long flat nose, lips, and a mouth that is just open. */
function head(c: Clay, s: Skin): void {
	const dark: Skin = { ...s, tint: [0.012, 0.011, 0.009] };
	body(
		c,
		[
			{ at: [0, 0.81, 0.03], r: [0.105, 0.1] },
			{ at: [0, 0.82, 0.11], r: [0.1, 0.092] },
			{ at: [0, 0.822, 0.155], r: [0.083, 0.077] },
			{ at: [0, 0.803, 0.187], r: [0.062, 0.06], worn: 0.15 },
			{ at: [0, 0.79, 0.225], r: [0.054, 0.05], worn: 0.35 },
			{ at: [0, 0.784, 0.262], r: [0.05, 0.043], worn: 0.6 },
			{ at: [0, 0.784, 0.285], r: [0.036, 0.031], worn: 0.75 },
			{ at: [0, 0.784, 0.293], r: [0.004, 0.004], worn: 0.7 }
		],
		s,
		16
	);
	// Chin and lower jaw, a dark gap over them.
	mass(c, [0, 0.738, 0.215], [0.043, 0.012, 0.058], dark, 8);
	mass(c, [0, 0.716, 0.208], [0.044, 0.024, 0.058], metal(s, [0, 0, 1], 0.2), 10);
	mass(c, [0, 0.812, 0.282], [0.027, 0.015, 0.016], dark, 8);
	for (const k of [-1, 1]) {
		mass(c, [k * 0.026, 0.768, 0.262], [0.031, 0.027, 0.034], metal(s, [0, 0, 1], 0.5), 9);
		// The eye lies deep under a brow that runs down into the nose.
		mass(c, [k * 0.047, 0.832, 0.196], [0.019, 0.013, 0.014], dark, 8);
		body(
			c,
			[
				{ at: [k * 0.016, 0.842, 0.222], r: [0.008, 0.008] },
				{ at: [k * 0.036, 0.855, 0.213], r: [0.016, 0.013], worn: 0.3 },
				{ at: [k * 0.064, 0.857, 0.188], r: [0.017, 0.014], worn: 0.2 },
				{ at: [k * 0.084, 0.84, 0.158], r: [0.006, 0.006] }
			],
			s,
			6
		);
		mass(c, [k * 0.066, 0.796, 0.178], [0.03, 0.028, 0.03], metal(s, [0, 0.2, 1], 0.1), 8);
		mass(c, [k * 0.094, 0.892, 0.1], [0.026, 0.034, 0.018], metal(s, [0, 0.4, 1], 0.2), 7);
	}
}

/** Three toes of a paw. */
function paw(c: Clay, [x, y, z]: V3, w: number, s: Skin): void {
	mass(c, [x, y, z - w * 0.5], [w, y * 1.05, w * 1.15], metal(s, [0, 0.6, 0.6]), 8);
	for (const k of [-1, 0, 1])
		mass(
			c,
			[x + k * w * 0.6, y * 0.72, z + w * (0.32 - Math.abs(k) * 0.16)],
			[w * 0.36, y * 0.72, w * 0.55],
			metal(s, [0, 0.5, 0.8], 0.45),
			6
		);
}

/** The shield it holds before its breast, with a rim, a cross of fields and a boss. */
function shield(c: Clay, s: Skin): void {
	c.at(0, 0.235, 0.27, 0, () => {
		const outline = (k: number, z: number): V3[] =>
			Array.from({ length: 16 }, (_, i): V3 => {
				const a = (i / 16) * Math.PI * 2;
				const [x, y] = [Math.cos(a), Math.sin(a)];
				const wide = 0.135 * (1 - 0.22 * Math.max(-y, 0));
				return [x * wide * k, y * 0.215 * k, z - x * x * 0.03 * k];
			});
		const rings = [outline(1, -0.03), outline(1.04, 0.012), outline(0.86, 0.022), outline(0.82, 0)];
		const tones = [metal(s, [0, -1, 0]), metal(s, [0, 0, 1], 0.7), metal(s, [0, -0.6, 0.5])];
		for (let j = 0; j < 3; j++)
			for (let i = 0; i < 16; i++) {
				const k = (i + 1) % 16;
				c.flat([rings[j]![i]!, rings[j]![k]!, rings[j + 1]![k]!, rings[j + 1]![i]!], tones[j]!);
			}
		c.flat(rings[3]!, metal(s, [0, 0, 1]));
		mass(c, [0, 0, 0.004], [0.05, 0.07, 0.022], metal(s, [0, 0, 1], 0.55), 10);
		for (const [x, y] of [
			[0, 0.11],
			[0, -0.11],
			[0.068, 0.02],
			[-0.068, 0.02]
		] as const)
			mass(c, [x, y, 0], [0.024, 0.036, 0.01], metal(s, [0, 0, 1], 0.2), 7);
	});
}

/** The trunk and the four legs of a lion that sits upright. */
function sitting(c: Clay, s: Skin): void {
	body(
		c,
		[
			{ at: [0, 0.02, -0.3], r: [0.1, 0.05] },
			{ at: [0, 0.1, -0.29], r: [0.165, 0.11] },
			{ at: [0, 0.21, -0.235], r: [0.18, 0.165] },
			{ at: [0, 0.34, -0.155], r: [0.158, 0.17] },
			{ at: [0, 0.46, -0.07], r: [0.168, 0.175] },
			{ at: [0, 0.56, -0.015], r: [0.182, 0.175] },
			{ at: [0, 0.66, 0], r: [0.14, 0.14] }
		],
		s
	);
	for (const k of [-1, 1]) {
		// The thigh is one broad oval that ends in the long hind foot.
		c.at(k * 0.155, 0.185, -0.115, 0, () =>
			body(
				c,
				[
					{ at: [0, 0.12, -0.1], r: [0.03, 0.04] },
					{ at: [k * 0.02, 0.085, -0.05], r: [0.075, 0.1] },
					{ at: [k * 0.03, 0.03, 0.02], r: [0.085, 0.13] },
					{ at: [k * 0.03, -0.04, 0.085], r: [0.07, 0.1], worn: 0.15 },
					{ at: [k * 0.03, -0.1, 0.13], r: [0.04, 0.05], worn: 0.1 },
					{ at: [k * 0.03, -0.13, 0.15], r: [0.004, 0.004] }
				],
				s,
				12
			)
		);
		paw(c, [k * 0.2, 0.045, 0.13], 0.06, s);
		body(
			c,
			[
				{ at: [k * 0.125, 0.6, 0.03], r: [0.055, 0.06] },
				{ at: [k * 0.135, 0.54, 0.05], r: [0.08, 0.09] },
				{ at: [k * 0.135, 0.44, 0.085], r: [0.074, 0.076] },
				{ at: [k * 0.125, 0.3, 0.125], r: [0.05, 0.053] },
				{ at: [k * 0.122, 0.24, 0.14], r: [0.053, 0.054], worn: 0.1 },
				{ at: [k * 0.118, 0.12, 0.15], r: [0.042, 0.044] },
				{ at: [k * 0.115, 0.04, 0.165], r: [0.05, 0.05] }
			],
			s,
			10
		);
		paw(c, [k * 0.115, 0.045, 0.235], 0.058, s);
	}
	const tail = [
		[0.02, 0.05, -0.38],
		[0.17, 0.04, -0.34],
		[0.27, 0.045, -0.2],
		[0.285, 0.07, -0.05],
		[0.27, 0.13, 0.03]
	] as const;
	for (let i = 0; i + 1 < tail.length; i++) {
		const [a, b] = [tail[i]!, tail[i + 1]!];
		const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
		const l = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2;
		c.at(mid[0], mid[1], mid[2], Math.atan2(b[2] - a[2], b[0] - a[0]), () =>
			mass(c, [0, 0, 0], [l * 1.3, 0.024, 0.024], metal(s, [0, 0.6, 0]), 7)
		);
	}
	mass(c, [0.262, 0.17, 0.045], [0.032, 0.055, 0.034], metal(s, [0, 0.3, 0.5], 0.2), 7);
}

/** A lion on its haunches behind its shield, `h` metres high; `s` is 1 or its mirror image, -1. */
export function lion(
	c: Clay,
	at: V3,
	h: number,
	s: 1 | -1,
	bronze = skin('plain', 0x6b6044)
): void {
	const make = () => {
		if (!c.detail) {
			mass(c, [0, 0.45, 0], [0.2, 0.5, 0.26], bronze, 5);
			return;
		}
		sitting(c, bronze);
		shield(c, bronze);
		// It looks a little towards the gate.
		c.at(0, 0, 0.01, 0.22, () => {
			mane(c, bronze);
			head(c, bronze);
		});
	};
	c.at(at[0], at[1], at[2], 0, make, [s * h, h, h]);
}
