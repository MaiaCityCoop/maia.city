// The roofs of all houses, plane by plane. Every plane knows its own frame: metres along its eaves
// and over them, and where its edges run, so that the shader can lay ridge tiles, gutters, snow
// guards and roof windows where a roofer puts them.
import { face } from './frame';
import type { Baked, House, Stretch } from './houses';
import { pick } from './houses';
import { bare, type Skin, type Soup, STUFF } from './soup';

type Spot = readonly [number, number, number];
type Plane = { up: Spot; corners: number[] };

/** Bits of a roof's skin. */
export const ROOFS = {
	/** Looks out on a yard: more windows, and more often sheet metal. */
	yard: 1,
	/** Windows and dormers are painted, because none are modelled here. */
	painted: 2,
	/** The coping of a parapet around a flat deck. */
	coping: 4,
	/** Only the rows above the modelled dormers are painted. */
	upper: 8,
	/** No roof at all, but a fire wall that rises over the roof next door. */
	free: 64
} as const;
/** Insets may be negative; the skin keeps only numbers above zero. */
const SHIFT = 100;
const SUNK = 4;
/** Zinc and painted sheet on the yard side of an old tiled roof. */
const SHEET = [
	[118, 121, 122],
	[98, 100, 103],
	[108, 98, 90]
] as const;

/** Triangles that share corners and look the same way make one plane. */
function planesOf(h: House, c: Baked, at: (v: number) => Spot): Plane[] {
	const home = new Map<string, Plane>();
	const planes = new Set<Plane>();
	for (let t = h.at.from; t < h.at.to; t += 3) {
		const corners = [0, 1, 2].map((k) => c.roofIndex[t + k]!);
		const [p, q, r] = corners.map(at) as [Spot, Spot, Spot];
		const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
		const [wx, wy, wz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
		const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
		const len = Math.hypot(...n);
		if (len < 1e-4) continue;
		const up = [n[0]! / len, n[1]! / len, n[2]! / len] as const;
		const side = up.map((v) => Math.round(v * 12)).join();
		const keys = corners.map((v) => `${v}:${side}`);
		const known = [...new Set(keys.flatMap((k) => home.get(k) ?? []))].filter((o) => planes.has(o));
		const plane = known[0] ?? { up, corners: [] };
		planes.add(plane);
		for (const other of known.slice(1)) {
			plane.corners.push(...other.corners);
			planes.delete(other);
			for (const [k, o] of home) if (o === other) home.set(k, plane);
		}
		plane.corners.push(...corners);
		for (const k of keys) home.set(k, plane);
	}
	return [...planes];
}

/** The wall below a slope: the one that looks the same way and stands nearest to its foot. */
function wallUnder(h: House, up: Spot, foot: Spot): Stretch | undefined {
	const flat = Math.hypot(up[0], up[2]) || 1;
	let best: Stretch | undefined;
	let least = 4;
	for (const s of h.rings.flat()) {
		const [nx, nz] = [(s.bz - s.az) / s.length, -(s.bx - s.ax) / s.length];
		if ((nx * up[0] + nz * up[2]) / flat < 0.9) continue;
		const off = Math.abs((foot[0] - s.ax) * nx + (foot[2] - s.az) * nz);
		if (off < least) [best, least] = [s, off];
	}
	return best;
}

/** Square metres of a plane, from its triangles. */
function sizeOf(corners: readonly number[], at: (v: number) => Spot): number {
	let twice = 0;
	for (let k = 0; k < corners.length; k += 3) {
		const [p, q, r] = [at(corners[k]!), at(corners[k + 1]!), at(corners[k + 2]!)];
		const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
		const [wx, wy, wz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
		twice += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
	}
	return twice / 2;
}

type Laid = { skin: Skin; at: (p: Spot) => readonly [number, number] };
const least = (list: readonly number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
const most = (list: readonly number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);

/** A slope's frame: along its foot, and its height over the eaves. */
function sloped(h: House, up: Spot, spots: readonly Spot[], size: number): Laid {
	const flat = Math.hypot(up[0], up[2]);
	const along = (p: Spot) => (p[0] * up[2] - p[2] * up[0]) / flat;
	const eaves = h.base + h.eaves;
	const [low, high] = [least(spots.map((p) => p[1])), most(spots.map((p) => p[1]))];
	const near = (y: number) => spots.filter((p) => Math.abs(p[1] - y) < 0.06).map(along);
	const [foot, head] = [near(low), near(high)];
	const [from, to] = [least(foot), most(foot)];
	const all = spots.map(along);
	const start = Math.min(from, least(all));
	const under = wallUnder(h, up, spots.find((p) => Math.abs(p[1] - low) < 0.06)!);
	const yard = under?.facing === 'yard';
	// Only a whole side of a roof is ever covered anew, up to its ridge; never a splinter of it.
	const whole = size > 40 && most(head) - least(head) > 3;
	const patched = whole && h.cover === 'tile' && yard && h.core && pick(h.seed, 300) < 0.24;
	const base = patched
		? bare(STUFF.slate, h.seed, SHEET[Math.floor(pick(h.seed, 301) * 3)]!)
		: bare(STUFF[h.cover], h.seed, h.roof);
	const inset = (v: number) => Math.min(Math.max(v + SHIFT, 0), 600);
	// Nobody lives under the roof of a church.
	const lived = h.style !== 'solemn' && h.style !== 'shed';
	const openings = lived ? (h.core ? ROOFS.upper : ROOFS.painted) : 0;
	const skin: Skin = {
		...base,
		// How long the foot is and where it begins, and how high the whole roof rises.
		size: [to - from, h.top - h.eaves, from - start, 0],
		rows: [
			Math.round((low - eaves + SUNK) * 100),
			Math.round((high - eaves + SUNK) * 100),
			inset(least(head) - from),
			inset(to - most(head))
		],
		flags: (yard ? ROOFS.yard : 0) | openings
	};
	return { skin, at: (p) => [along(p) - start, p[1] - eaves] };
}

/** A deck's frame: along the longest wall of its house and across it. */
function flat(h: House, spots: readonly Spot[]): Laid {
	const long = h.rings[0]!.reduce((a, b) => (b.length > a.length ? b : a));
	const [tx, tz] = [(long.bx - long.ax) / long.length, (long.bz - long.az) / long.length];
	const [us, vs] = [
		spots.map((p) => p[0] * tx + p[2] * tz),
		spots.map((p) => p[2] * tx - p[0] * tz)
	];
	const [u0, v0] = [least(us), least(vs)];
	const y = most(spots.map((p) => p[1])) - h.base - h.eaves;
	// Around a sunken deck the coping lies as high as the walls end.
	const coping = h.cover === 'deck' && h.core && y > -0.1 && h.at.to - h.at.from > 60;
	const skin: Skin = {
		...bare(STUFF[h.cover], h.seed, h.roof),
		size: [most(us) - u0, most(vs) - v0, 0, 0],
		rows: [1, 0, 0, 0],
		flags: coping ? ROOFS.coping : 0
	};
	return { skin, at: (p) => [p[0] * tx + p[2] * tz - u0, p[2] * tx - p[0] * tz - v0] };
}

/** The triangle a gable leaves over the last storey is wall, not roof. */
function gable(h: House, up: Spot): Laid {
	const skin: Skin = {
		...bare(h.style === 'brick' ? STUFF.bricks : STUFF.blind, h.seed, h.wall),
		size: [0, h.eaves - h.bottom, 0, 0],
		flags: ROOFS.free
	};
	return {
		skin,
		at: (p) => [(p[0] * -up[2] + p[2] * up[0] + 4000) % 400, p[1] - h.base - h.bottom]
	};
}

/** Sheet or tiles along the top of a wall that ends over the roof next door. */
function coping(
	soup: Soup,
	h: House,
	up: Spot,
	corners: readonly number[],
	at: (v: number) => Spot
) {
	const skin =
		pick(h.seed, 302) < 0.4
			? bare(STUFF.trim, h.seed, h.roof)
			: bare(STUFF.metal, h.seed, [126, 118, 108]);
	const met = new Map<string, number>();
	const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
	const edges = corners.map((v, i) => {
		const next = i % 3 === 2 ? corners[i - 2]! : corners[i + 1]!;
		met.set(key(v, next), (met.get(key(v, next)) ?? 0) + 1);
		return [v, next, corners[i % 3 ? i - 1 : i + 2]!] as const;
	});
	for (const [v, next, other] of edges) {
		if (met.get(key(v, next)) !== 1) continue;
		const [a, b, c] = [at(v), at(next), at(other)];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
		const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
		if (long < 2 || flat < 1) continue;
		// The wall must lie below this edge, not above it.
		const t = ((c[0] - a[0]) * (b[0] - a[0]) + (c[2] - a[2]) * (b[2] - a[2])) / flat ** 2;
		if (c[1] > a[1] + (b[1] - a[1]) * t - 0.2) continue;
		const over = (p: Spot, out: number): Spot => [
			p[0] + up[0] * out,
			p[1] + 0.06,
			p[2] + up[2] * out
		];
		face(soup, [over(a, 0.05), over(b, 0.05), over(b, -0.2), over(a, -0.2)], [0, 1, 0], skin);
	}
}

export function roofs(soup: Soup, h: House, c: Baked): void {
	const y0 = h.base + h.eaves;
	const spot = (v: number): Spot => {
		const i = h.at.point + v;
		return [c.roofXZ[i * 2]! / 100, y0 + c.roofY[i]! / 100, c.roofXZ[i * 2 + 1]! / 100];
	};
	for (const { up, corners } of planesOf(h, c, spot)) {
		const spots = [...new Set(corners)].map(spot);
		const upright = Math.abs(up[1]) < 0.1;
		const { skin, at } =
			upright && h.cover !== 'deck'
				? gable(h, up)
				: up[1] > 0.985 || upright
					? flat(h, spots)
					: sloped(h, up, spots, sizeOf(corners, spot));
		if (upright && h.core && h.cover !== 'deck') coping(soup, h, up, corners, spot);
		const made = new Map<number, number>();
		const ids = corners.map((v) => {
			let i = made.get(v);
			if (i === undefined) {
				const p = spot(v);
				made.set(v, (i = soup.corner(p, up, ...at(p), skin)));
			}
			return i;
		});
		for (let k = 0; k < ids.length; k += 3) soup.triangle(ids[k]!, ids[k + 1]!, ids[k + 2]!);
	}
}
