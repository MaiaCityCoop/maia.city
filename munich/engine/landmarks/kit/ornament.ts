// The small things a front is recognised by: pinnacles, columns, balustrades, dormers, figures.
import type { Clay, V2, V3 } from './clay';
import { box, gable, lathe, moulding, polygon, prism, rectangle } from './shapes';
import { CLOCK, dim, GOLD, LEAD, type Skin } from './skins';

/** A Gothic pinnacle: a shaft, four small gables and a spire with crockets. */
export function pinnacle(c: Clay, [x, y, z]: V3, w: number, h: number, skin: Skin): void {
	const shaft = h * 0.42;
	prism(c, rectangle(w, w, x, z), y, y + shaft, skin);
	if (c.detail) {
		moulding(c, rectangle(w, w, x, z), y + shaft - w * 0.18, ledge2(w * 0.16, w * 0.3), skin);
		for (let i = 0; i < 4; i++)
			c.at(x, y + shaft, z, (i * Math.PI) / 2, () => {
				const [a, b] = [w * 0.62, w * 0.62];
				c.flat(
					[
						[-a, 0, b],
						[a, 0, b],
						[0, w * 1.5, b * 0.55]
					],
					skin
				);
			});
	}
	prism(c, rectangle(w * 1.05, w * 1.05, x, z), y + shaft, y + h, skin, { taper: 0 });
	if (!c.detail) return;
	const rise = h - shaft;
	for (let k = 1; k < 5; k++) {
		const r = w * 0.52 * (1 - k / 5.4);
		for (const [i, j] of [
			[1, 1],
			[1, -1],
			[-1, 1],
			[-1, -1]
		] as const) {
			const s = w * 0.2 * (1 - k * 0.12);
			box(c, [x + i * r, y + shaft + (rise * k) / 5.4, z + j * r], [s, s * 1.2, s], skin, 'down');
		}
	}
	const bud: V2[] = [
		[0, -w * 0.5],
		[w * 0.24, -w * 0.2],
		[0, w * 0.3]
	];
	c.at(x, y + h, z, 0, () => lathe(c, bud, skin, { sides: 5 }));
}
const ledge2 = (out: number, high: number): V2[] => [
	[0, 0],
	[out, high * 0.4],
	[out, high * 0.7],
	[0, high]
];

export type Order = 'plain' | 'leafed';
/** A column or half column with its base and capital, `h` metres in all. */
export function column(
	c: Clay,
	[x, y, z]: V3,
	r: number,
	h: number,
	skin: Skin,
	order: Order = 'plain'
): void {
	const sides = c.detail ? 14 : 6;
	const top = h - r * (order === 'leafed' ? 2.4 : 1);
	c.at(x, y, z, 0, () => {
		box(c, [0, 0, 0], [r * 2.8, r * 0.45, r * 2.8], skin);
		const base: V2[] = c.detail
			? [
					[r * 1.35, r * 0.45],
					[r * 1.35, r * 0.7],
					[r * 1.08, r * 0.85],
					[r, r * 1.1]
				]
			: [[r, r * 0.45]];
		const head: V2[] =
			order === 'leafed'
				? [
						[r * 0.86, top],
						[r * 0.98, top + r * 0.8],
						[r * 1.3, top + r * 2]
					]
				: [
						[r * 0.86, top],
						[r * 1.2, top + r * 0.6]
					];
		// A column swells: it is thinner at the top but not evenly so.
		lathe(c, [...base, [r * 0.97, h * 0.4], ...head], skin, { sides });
		box(c, [0, h - r * 0.42, 0], [r * 2.7, r * 0.42, r * 2.7], skin, 'none');
	});
}

/** A row of balusters between two rails, from (0,0) along x. The skyline sees a solid parapet. */
export function balustrade(c: Clay, length: number, y: number, h: number, skin: Skin): void {
	const deep = h * 0.28;
	if (!c.detail) {
		box(c, [length / 2, y, -deep / 2], [length, h, deep], skin);
		return;
	}
	box(c, [length / 2, y, -deep / 2], [length, h * 0.18, deep], skin);
	box(c, [length / 2, y + h * 0.84, -deep / 2], [length, h * 0.16, deep * 1.15], skin, 'none');
	const n = Math.max(Math.round(length / (h * 0.34)), 1);
	for (let i = 0; i < n; i++) {
		const x = ((i + 0.5) * length) / n;
		const r = h * 0.085;
		c.at(x, y + h * 0.18, -deep / 2, 0, () =>
			lathe(
				c,
				[
					[r * 0.8, 0],
					[r * 1.35, h * 0.2],
					[r * 0.6, h * 0.48],
					[r, h * 0.66]
				],
				skin,
				{
					sides: 6
				}
			)
		);
	}
}

/** A parapet of cut stone: solid, with the openwork as relief. */
export function parapet(c: Clay, length: number, y: number, h: number, stone: Skin, relief: Skin) {
	const d = 0.28;
	c.flat(
		[
			[0, y, 0],
			[length, y, 0],
			[length, y + h, 0],
			[0, y + h, 0]
		],
		relief,
		{
			uv: [
				[0, 0],
				[length / h, 0],
				[length / h, 1],
				[0, 1]
			]
		}
	);
	c.flat(
		[
			[length, y, -d],
			[0, y, -d],
			[0, y + h, -d],
			[length, y + h, -d]
		],
		relief
	);
	box(c, [length / 2, y + h, -d / 2], [length, 0.16, d * 1.4], stone, 'none');
}

/** A dormer in a roof whose slope is `pitch` (rise over run); its front stands at z = 0. */
export function dormer(
	c: Clay,
	w: number,
	h: number,
	pitch: number,
	stone: Skin,
	roof: Skin,
	glass: Skin = LEAD
): void {
	const deep = (h + w * 0.8) / pitch;
	const [a, b] = [-w / 2, w / 2];
	c.flat(
		[
			[a, 0, 0],
			[b, 0, 0],
			[b, h, 0],
			[0, h + w * 0.8, 0],
			[a, h, 0]
		],
		stone
	);
	const g = w * 0.3;
	c.flat(
		[
			[-g, h * 0.18, 0.02],
			[g, h * 0.18, 0.02],
			[g, h * 0.95, 0.02],
			[-g, h * 0.95, 0.02]
		],
		glass
	);
	const side = h / pitch;
	c.flat(
		[
			[b, 0, 0],
			[b, h, -side],
			[b, h, 0]
		],
		stone
	);
	c.flat(
		[
			[a, 0, 0],
			[a, h, 0],
			[a, h, -side]
		],
		stone
	);
	c.at(0, 0, 0, Math.PI / 2, () => gable(c, [-deep, a, 0.15, b], h, w * 0.8, roof, { over: 0.12 }));
}

/** A clock on a wall: its hands are drawn by the material, so they show the city's own hour. */
export function clock(
	c: Clay,
	[x, y, z]: V3,
	r: number,
	{ face = CLOCK, rim = GOLD as Skin | null, backwards = false, square = false } = {}
): void {
	const n = square ? 4 : c.detail ? 28 : 10;
	const start = square ? Math.PI / 4 : 0;
	const size = square ? r * Math.SQRT2 : r;
	const ring = Array.from({ length: n }, (_, i): V2 => {
		const a = start + (i / n) * Math.PI * 2;
		return [Math.cos(a) * size, Math.sin(a) * size];
	});
	c.flat(
		ring.map(([p, q]): V3 => [x + p, y + q, z]),
		face,
		{ uv: ring.map(([p, q]): V2 => [0.5 + ((backwards ? -p : p) / r) * 0.5, 0.5 + (q / r) * 0.5]) }
	);
	if (!rim || !c.detail) return;
	ring.forEach(([p, q], i) => {
		const [s, t] = ring[(i + 1) % n]!;
		const o = 1.09;
		const at = (u: number, v: number, k: number, d: number): V3 => [x + u * k, y + v * k, z + d];
		c.flat([at(p, q, o, 0), at(s, t, o, 0), at(s, t, o, 0.12), at(p, q, o, 0.12)].reverse(), rim);
		c.flat([at(p, q, o, 0.12), at(s, t, o, 0.12), at(s, t, 1, 0.08), at(p, q, 1, 0.08)], rim);
	});
}

/** A copper ball and cross, the end of nearly every tower here. */
export function finial(c: Clay, [x, y, z]: V3, r: number, h: number, skin: Skin = GOLD): void {
	const round: V2[] = [
		[0, -r],
		[r * 0.72, -r * 0.7],
		[r, 0],
		[r * 0.72, r * 0.7],
		[0, r]
	];
	c.at(x, y + r, z, 0, () => {
		lathe(c, round, skin, { sides: c.detail ? 10 : 5 });
		if (h <= 0) return;
		const w = Math.max(h * 0.055, 0.06);
		box(c, [0, r * 0.8, 0], [w, h, w], skin);
		box(c, [0, r * 0.8 + h * 0.6, 0], [h * 0.46, w, w], skin, 'none');
	});
}

/** A round-headed niche with a figure is too small to see from afar, so only the near model has it. */
export function figure(c: Clay, [x, y, z]: V3, h: number, skin: Skin, turn = 0): void {
	c.at(x, y, z, turn, () => {
		if (!c.detail) {
			prism(c, polygon(4, h * 0.15), 0, h, skin, { taper: 0.4 });
			return;
		}
		const robe: V2[] = [
			[0.17, 0],
			[0.18, 0.05],
			[0.13, 0.3],
			[0.125, 0.5],
			[0.15, 0.66],
			[0.155, 0.76],
			[0.1, 0.83],
			[0.045, 0.86]
		];
		lathe(
			c,
			robe.map(([r, t]): V2 => [r * h, t * h]),
			skin,
			{ sides: 8 }
		);
		lathe(
			c,
			[
				[0, 0.84],
				[0.055, 0.87],
				[0.065, 0.92],
				[0.045, 0.98],
				[0, 1]
			].map(([r, t]): V2 => [r! * h, t! * h]),
			skin,
			{ sides: 7 }
		);
		// One arm bent forward and one down give the outline of a person and not of a skittle.
		limb(c, [0.15 * h, 0.74 * h, 0], [0.2 * h, 0.54 * h, 0.08 * h], 0.045 * h, skin);
		limb(c, [0.2 * h, 0.54 * h, 0.08 * h], [0.08 * h, 0.6 * h, 0.2 * h], 0.038 * h, skin);
		limb(c, [-0.15 * h, 0.74 * h, 0], [-0.2 * h, 0.44 * h, 0.06 * h], 0.045 * h, skin);
	});
}

/** A round bar between two points. */
export function limb(c: Clay, a: V3, b: V3, r: number, skin: Skin, thin = 0.8, sides = 5): void {
	const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	const l = Math.hypot(...d);
	const y: V3 = [d[0] / l, d[1] / l, d[2] / l];
	const side: V3 = Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
	const x = unit(cross(side, y));
	const z = cross(x, y);
	const at = (p: V3, q: number, k: number): V3 => {
		const [u, v] = [Math.cos(q) * k, Math.sin(q) * k];
		return [p[0] + x[0] * u + z[0] * v, p[1] + x[1] * u + z[1] * v, p[2] + x[2] * u + z[2] * v];
	};
	for (let i = 0; i < sides; i++) {
		const [p, q] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
		c.flat([at(a, q, r), at(a, p, r), at(b, p, r * thin), at(b, q, r * thin)], skin);
	}
}
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

/** A ball squeezed into any size: the building block of beasts and bushes. */
export function lump(c: Clay, [x, y, z]: V3, size: V3, skin: Skin, sides = 8): void {
	const half: V2[] = [-1, -0.7, 0, 0.7, 1].map((s): V2 => [Math.sqrt(1 - s * s), s]);
	c.at(x, y, z, 0, () => lathe(c, half, skin, { sides }), size);
}

/** A standing lion, looking along +x, `h` metres to the top of its mane. */
export function lion(c: Clay, at: V3, h: number, turn: number, skin: Skin): void {
	c.at(
		at[0],
		at[1],
		at[2],
		turn,
		() => {
			if (!c.detail) {
				box(c, [0, 0, 0], [1.3, 0.75, 0.42], skin);
				box(c, [0.5, 0.6, 0], [0.5, 0.4, 0.45], skin);
				return;
			}
			lump(c, [-0.05, 0.6, 0], [0.62, 0.2, 0.2], skin);
			lump(c, [-0.5, 0.58, 0], [0.24, 0.24, 0.21], skin);
			lump(c, [0.42, 0.7, 0], [0.27, 0.3, 0.25], dim(skin, 0.85));
			lump(c, [0.62, 0.86, 0], [0.19, 0.17, 0.16], skin);
			lump(c, [0.78, 0.82, 0], [0.11, 0.08, 0.09], skin);
			for (const [x, z, lean] of [
				[0.45, 0.13, 0.1],
				[0.4, -0.13, -0.02],
				[-0.55, 0.13, -0.1],
				[-0.5, -0.13, 0.06]
			] as const) {
				limb(c, [x, 0.55, z], [x + lean, 0.06, z], 0.085, skin, 0.65, 6);
				box(c, [x + lean + 0.04, 0, z], [0.18, 0.09, 0.12], skin);
			}
			limb(c, [-0.7, 0.62, 0], [-0.86, 0.3, 0.05], 0.03, skin);
			limb(c, [-0.86, 0.3, 0.05], [-0.98, 0.42, 0.05], 0.03, skin, 1.7);
		},
		h
	);
}
