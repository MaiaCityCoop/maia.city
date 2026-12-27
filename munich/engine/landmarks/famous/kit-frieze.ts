// What lies on the columns: the Doric frieze with its triglyphs, the toothed and the bracketed
// cornice, coffered ceilings, broad steps, and a niche framed like a little temple.
import type { Clay, V2, V3 } from '../kit/clay';
import { pediment, pilaster } from '../kit/classic';
import { box, cornice, lidded, moulding } from '../kit/shapes';
import { dim, type Skin } from '../kit/skins';
import { cutout } from './kit-far';
import { statue, type Pose } from './kit-statue';

/** A block with three upright bars, `w` wide and `h` high, its foot in the middle at x, y. */
function triglyph(
	c: Clay,
	x: number,
	y: number,
	w: number,
	h: number,
	z: number,
	skin: Skin
): void {
	if (!c.detail) {
		box(c, [x, y, z + 0.04], [w, h, 0.08], dim(skin, 0.8), 'n up down');
		return;
	}
	const [p, d] = [0.09, 0.075];
	// Half a groove at each edge and two whole ones between.
	const fold: V2[] = [
		[-0.5, p - d],
		[-0.41, p],
		[-0.25, p],
		[-0.165, p - d],
		[-0.08, p],
		[0.08, p],
		[0.165, p - d],
		[0.25, p],
		[0.41, p],
		[0.5, p - d]
	];
	const top = h * 0.88;
	for (let i = 0; i + 1 < fold.length; i++) {
		const [[a, za], [b, zb]] = [fold[i]!, fold[i + 1]!];
		const shade = [za, zb, zb, za].map((v) => (v < p ? 0.62 : 1));
		c.flat(
			[
				[x + a * w, y, z + za],
				[x + b * w, y, z + zb],
				[x + b * w, y + top, z + zb],
				[x + a * w, y + top, z + za]
			],
			skin,
			{ shade }
		);
	}
	box(c, [x, y + top, z + p / 2], [w * 1.02, h - top, p + 0.03], skin, 'n');
	box(c, [x, y - h * 0.2, z + 0.06], [w, h * 0.06, 0.12], skin, 'n');
	for (let i = 0; i < 6; i++)
		box(
			c,
			[x + ((i + 0.5) / 6 - 0.5) * w, y - h * 0.27, z + 0.06],
			[w * 0.1, h * 0.07, 0.08],
			skin,
			'n up'
		);
}

export type Doric = { bays: number; out?: number; proud?: number; ends?: boolean };

/**
 * A Doric order's beam along x: architrave, frieze and cornice, `h` high in all, with a triglyph
 * over every bay's edge and middle where `bays` counts the distance between two triglyphs.
 */
export function doricBeam(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	skin: Skin,
	{ bays, out = 0.75, proud = 0, ends = true }: Doric
): void {
	const [low, mid] = [h * 0.38, h * 0.38];
	const run: V2[] = [
		[x0, -0.05],
		[x0, proud],
		[x1, proud],
		[x1, -0.05]
	];
	moulding(
		c,
		run,
		y,
		[
			[0.03, 0],
			[0.03, low * 0.9],
			[0.11, low * 0.9],
			[0.11, low],
			[0, low],
			[0, low + mid]
		],
		skin,
		false
	);
	moulding(
		c,
		run,
		y + low + mid,
		[
			[0, 0],
			[0.14, h * 0.02],
			[0.14, h * 0.05],
			[out * 0.92, h * 0.075],
			[out * 0.92, h * 0.17],
			[out, h * 0.18],
			[out, h * 0.235],
			[-0.1, h * 0.24]
		],
		skin,
		false
	);
	const wide = Math.min(mid * 0.72, ((x1 - x0) / bays) * 0.5);
	for (let i = 0; i <= bays; i++) {
		if (!ends && (i === 0 || i === bays)) continue;
		const x = x0 + wide / 2 + ((x1 - x0 - wide) * i) / bays;
		triglyph(c, x, y + low, wide, mid, proud, skin);
		if (c.detail)
			box(
				c,
				[x, y + low + mid + h * 0.035, proud + out * 0.5],
				[wide, h * 0.05, out * 0.74],
				skin,
				'n up'
			);
	}
}

/** Teeth under a cornice from x0 to x1: `size` wide, as far apart as they are wide, nearly. */
export function teeth(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	size: number,
	z: number,
	skin: Skin
): void {
	if (!c.detail) return;
	const n = Math.max(Math.round((x1 - x0) / (size * 1.75)), 1);
	for (let i = 0; i < n; i++)
		box(
			c,
			[x0 + ((i + 0.5) * (x1 - x0)) / n, y, z + size * 0.4],
			[size, size * 1.35, size * 0.8],
			skin,
			'n up'
		);
}

/** An Ionic or Corinthian beam: three stepped bands, a smooth frieze, teeth and a cornice. */
export function beam(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	skin: Skin,
	{ out = 0.7, proud = 0, tooth = 0.17 } = {}
): void {
	const run: V2[] = [
		[x0, -0.05],
		[x0, proud],
		[x1, proud],
		[x1, -0.05]
	];
	const bands: V2[] = [
		[0, 0],
		[0, h * 0.11],
		[0.05, h * 0.115],
		[0.05, h * 0.22],
		[0.1, h * 0.225],
		[0.1, h * 0.3],
		[0.2, h * 0.335],
		[0.2, h * 0.36],
		[0, h * 0.365],
		[0, h * 0.64]
	];
	// From afar one ledge between the bands and the frieze is all that shows.
	moulding(
		c,
		run,
		y,
		c.detail ? bands : bands.filter((_, i) => i % 3 === 0 || i === 8),
		skin,
		false
	);
	const back = Math.min(proud, (x1 - x0) / 2);
	moulding(c, run, y + h * 0.64, lidded(cornice(out, h * 0.36), back), skin, false);
	teeth(c, [x0, x1], y + h * 0.7, tooth, proud + 0.1, skin);
}

/** A moulded foot along a wall of width w: it turns the corners, and stops short at a way through. */
export function footing(
	c: Clay,
	w: number,
	profile: readonly V2[],
	skin: Skin,
	way?: { x: number; wide: number }
): void {
	const [start, end]: V2[][] = [
		[
			[0, -0.05],
			[0, 0]
		],
		[
			[w, 0],
			[w, -0.05]
		]
	];
	// From afar the foot is one block with a sloping top.
	const last = profile.length - 1;
	const line = c.detail ? profile : [profile[0]!, profile[last - 1]!, profile[last]!];
	const runs: V2[][] = way
		? [
				[...start!, [way.x - way.wide / 2 - 0.1, 0]],
				[[way.x + way.wide / 2 + 0.1, 0], ...end!]
			]
		: [[...start!, ...end!]];
	for (const run of runs) moulding(c, run, 0, line, skin, false);
}

/** The body of a beam behind its moulded front: what one sees of it from below and from inside. */
export function girder(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	[z0, z1]: readonly [number, number],
	skin: Skin
): void {
	if (c.detail) box(c, [(x0 + x1) / 2, y, (z0 + z1) / 2], [x1 - x0, h, z1 - z0], skin, 'up');
}

/** Steps along x that come out by `tread` each, from the ground up to `top`; the highest at z = 0. */
export function steps(
	c: Clay,
	[x0, x1]: readonly [number, number],
	top: number,
	n: number,
	tread: number,
	skin: Skin,
	deep = 1.2
): void {
	const count = c.detail ? n : Math.max(Math.round(n / 4), 2);
	const [rise, run] = [top / count, (tread * n) / count];
	for (let i = 0; i < count; i++) {
		const [y, z] = [top - i * rise, i * run];
		const low = i === count - 1 ? y - rise - deep : y - rise;
		c.flat(
			[
				[x0, low, z + run],
				[x1, low, z + run],
				[x1, y, z + run],
				[x0, y, z + run]
			],
			skin,
			{
				shade: [0.8, 0.8, 0.94, 0.94]
			}
		);
		c.flat(
			[
				[x0, y, z + run],
				[x1, y, z + run],
				[x1, y, z],
				[x0, y, z]
			],
			skin
		);
	}
}

/** A ceiling of sunk square fields, seen from below, over a rectangle x0..x1, z0..z1. */
export function coffers(
	c: Clay,
	[x0, z0, x1, z1]: readonly [number, number, number, number],
	y: number,
	size: number,
	skin: Skin,
	field: Skin = skin
): void {
	const flat = (a: number, b: number, p: number, q: number, at: number, s: Skin, shade: number) =>
		c.flat(
			[
				[a, at, p],
				[b, at, p],
				[b, at, q],
				[a, at, q]
			],
			dim(s, shade)
		);
	if (!c.detail) {
		flat(x0, x1, z0, z1, y, skin, 0.8);
		return;
	}
	const [n, m] = [
		Math.max(Math.round((x1 - x0) / size), 1),
		Math.max(Math.round((z1 - z0) / size), 1)
	];
	const [w, d] = [(x1 - x0) / n, (z1 - z0) / m];
	const rib = size * 0.14;
	for (let i = 0; i <= n; i++) {
		const x = x0 + i * w;
		flat(Math.max(x - rib, x0), Math.min(x + rib, x1), z0, z1, y, skin, 1);
	}
	for (let k = 0; k <= m; k++) {
		const z = z0 + k * d;
		flat(x0, x1, Math.max(z - rib, z0), Math.min(z + rib, z1), y - 0.004, skin, 1);
	}
	for (let i = 0; i < n; i++)
		for (let k = 0; k < m; k++) {
			const [a, b] = [x0 + i * w + rib, x0 + (i + 1) * w - rib];
			const [p, q] = [z0 + k * d + rib, z0 + (k + 1) * d - rib];
			const up = y + size * 0.16;
			flat(a, b, p, q, up, field, 0.72);
			const ring: V2[] = [
				[a, p],
				[a, q],
				[b, q],
				[b, p]
			];
			ring.forEach(([ax, az], e) => {
				const [bx, bz] = ring[(e + 1) % 4]!;
				const side: V3[] = [
					[ax, up, az],
					[bx, up, bz],
					[bx, y, bz],
					[ax, y, az]
				];
				c.flat(side, dim(skin, 0.7));
			});
		}
}

export type Shrine = {
	w: number;
	h: number;
	stone: Skin;
	/** Whoever stands in it; without marble it is empty. */
	marble?: Skin;
	pose?: Pose;
};

/** The reveal and the back of a rectangular or round-headed niche with somebody in it, framed by
 * two small pilasters and a gable. x is its middle, y the floor of the niche. */
export function shrine(c: Clay, x: number, y: number, how: Shrine): void {
	const { w, h, stone, marble, pose } = how;
	if (!c.detail) {
		box(c, [x, y + h, 0.16], [w * 1.9, h * 0.16, 0.32], stone, 'n up');
		c.flat(
			[
				[x - w * 0.95, y + h * 1.16, 0.3],
				[x + w * 0.95, y + h * 1.16, 0.3],
				[x, y + h * 1.16 + w * 0.42, 0.3]
			],
			stone
		);
		if (marble) cutout(c, [x, y + 0.1, 0.09], h * 0.84, marble, 1.15);
		return;
	}
	const post = w * 0.24;
	for (const s of [1, -1]) {
		pilaster(c, x + s * (w / 2 + post * 0.72), y, post, h, 0.22, stone);
	}
	const half = w / 2 + post * 1.5;
	box(c, [x, y - 0.42, 0.24], [half * 2 + 0.3, 0.42, 0.48], stone, 'n');
	for (const s of [1, -1])
		if (c.detail) box(c, [x + s * (half - 0.2), y - 0.95, 0.18], [0.3, 0.53, 0.36], stone, 'n up');
	box(c, [x, y + h, 0.14], [half * 2, h * 0.09, 0.28], stone, 'n');
	pediment(c, [x - half - 0.02, x + half + 0.02], y + h * 1.1, w * 0.42, stone, { out: 0.34 });
	if (!marble) return;
	box(c, [x, y, -0.1], [w * 0.5, 0.16, 0.6], stone, 'n');
	statue(c, [x, y + 0.16, -0.08], h * 0.8, marble, pose);
}
