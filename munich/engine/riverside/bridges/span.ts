// The body of a bridge that carries by arches: both faces with their rings of wedge stones, the
// vaults one sees from the water, piers with cutwaters, and the banks' own blocks at both ends.
// Everything is written in the bridge's frame: x along it, z to the right, y as high as the city.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { sheet } from '../../landmarks/kit/openings';
import { dim, type Skin } from '../../landmarks/kit/skins';

export type Arch = {
	/** Where the opening begins and ends along the bridge. */
	from: number;
	to: number;
	/** Height of its two feet and of its highest point, seen from below. */
	spring: number;
	crown: number;
	/** 0 is a piece of a circle, 1 a half ellipse, whose feet stand upright. */
	round?: number;
	/** Straight haunches instead: how much of the opening each of them takes, the rest is level. */
	bend?: number;
};

export type Body = {
	long: number;
	wide: number;
	arches: readonly Arch[];
	/** Down to here piers and end blocks go: below the bed. */
	foot: number;
	/** Height of the pavement along the bridge and across it. */
	level: (along: number, across: number) => number;
	stone: Skin;
	/** The vault's own skin, where it is not faced with stone. */
	vault?: Skin;
	/** Metres the wedge stones are high at the crown and at the feet; none without it. */
	ring?: [number, number];
	/** How far below the pavement the face ends and the cornice begins. */
	lip?: number;
};

/** The underside of an arch from one foot to the other, as [along, height]. */
export function curve({ from, to, spring, crown, round = 0, bend }: Arch, parts: number): V2[] {
	const [half, rise] = [(to - from) / 2, crown - spring];
	const mid = from + half;
	if (bend) {
		const slope = 2 * half * bend;
		return [
			[from, spring],
			[from + slope, crown],
			[to - slope, crown],
			[to, spring]
		];
	}
	const r = (half * half + rise * rise) / (2 * rise);
	return Array.from({ length: parts + 1 }, (_, i): V2 => {
		// Even steps of the angle, so the haunches get as many corners as the crown.
		const a = Math.PI * (1 - i / parts);
		const x = round ? Math.cos(a) * half : -half + (2 * half * i) / parts;
		const circle = Math.sqrt(Math.max(r * r - x * x, 0)) - (r - rise);
		const oval = Math.sqrt(Math.max(1 - (x / half) ** 2, 0)) * rise;
		return [mid + x, spring + circle * (1 - round) + oval * round];
	});
}

const partsOf = (c: Clay, a: Arch) =>
	c.detail ? Math.max(Math.round((a.to - a.from) / 1.1), 12) : 12;

/** One face of the bridge as an outline, its feet and arches below and the street's line above. */
export function faceOf(c: Clay, body: Body, across: number): V2[] {
	const { long, arches, foot, level, lip = 0 } = body;
	const out: V2[] = [[0, foot]];
	for (const arch of arches) {
		const under = curve(arch, partsOf(c, arch));
		out.push([arch.from, foot]);
		out.push(...under);
		out.push([arch.to, foot]);
	}
	out.push([long, foot]);
	const n = Math.max(Math.round(long / 5), 2);
	for (let i = n; i >= 0; i--) out.push([(i / n) * long, level((i / n) * long, across) - lip]);
	return out.filter(([x, y], i) => {
		const [px, py] = out[(i + out.length - 1) % out.length]!;
		return Math.hypot(x - px, y - py) > 1e-3;
	});
}

/** Runs `make` for the right side, then for the left one, always with the face looking at +z. */
export function bothSides(
	c: Clay,
	{ long, wide }: Pick<Body, 'long' | 'wide'>,
	make: (along: (x: number) => number, side: 1 | -1) => void
): void {
	c.at(0, 0, wide / 2, 0, () => make((x) => x, 1));
	c.at(long, 0, -wide / 2, Math.PI, () => make((x) => long - x, -1));
}

function vault(c: Clay, body: Body, arch: Arch): void {
	const { wide, foot } = body;
	const skin = body.vault ?? body.stone;
	const line = curve(arch, partsOf(c, arch));
	const [l, r] = [-wide / 2, wide / 2];
	const normal = (i: number): V3 => {
		const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
		const s = Math.hypot(b[0] - a[0], b[1] - a[1]);
		return [(b[1] - a[1]) / s, -(b[0] - a[0]) / s, 0];
	};
	let run = 0;
	for (let i = 0; i + 1 < line.length; i++) {
		const [[ax, ay], [bx, by]] = [line[i]!, line[i + 1]!];
		const next = run + Math.hypot(bx - ax, by - ay);
		const [n0, n1] = [normal(i), normal(i + 1)];
		// The light of the river reaches in from both sides and fades towards the middle.
		for (const [z0, z1, s0, s1] of [
			[l, l * 0.4, 0.86, 0.5],
			[l * 0.4, r * 0.4, 0.5, 0.5],
			[r * 0.4, r, 0.5, 0.86]
		] as const)
			c.flat(
				[
					[ax, ay, z0],
					[bx, by, z0],
					[bx, by, z1],
					[ax, ay, z1]
				],
				skin,
				{
					normals: [n0, n1, n1, n0],
					shade: [s0, s0, s1, s1],
					uv: [
						[run / skin.span, z0 / skin.span],
						[next / skin.span, z0 / skin.span],
						[next / skin.span, z1 / skin.span],
						[run / skin.span, z1 / skin.span]
					]
				}
			);
		run = next;
	}
	for (const [x, way] of [
		[arch.from, 1],
		[arch.to, -1]
	] as const) {
		const wall: V3[] = [
			[x, foot, r],
			[x, foot, l],
			[x, arch.spring, l],
			[x, arch.spring, r]
		];
		c.flat(way > 0 ? wall : wall.reverse(), body.stone, { shade: [0.62, 0.62, 0.7, 0.7] });
	}
}

/** The wedge stones around an opening, each a little proud and with a joint one can see. */
function wedges(c: Clay, body: Body, arch: Arch, along: (x: number) => number): void {
	const [top, side] = body.ring!;
	const each = c.detail ? 0.95 : 2.2;
	const line = curve(arch, 48);
	const n = Math.round((arch.to - arch.from) / each / 2) * 2 + 1;
	const at = (t: number): { p: V2; out: V2; high: number } => {
		const k = Math.min(t * 48, 47.999);
		const i = Math.floor(k);
		const [a, b] = [line[i]!, line[i + 1]!];
		const s = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const f = k - i;
		return {
			p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f],
			out: [-(b[1] - a[1]) / s, (b[0] - a[0]) / s],
			high: top + (side - top) * Math.abs(t * 2 - 1) ** 1.6
		};
	};
	const gap = c.detail ? 0.014 / ((arch.to - arch.from) / n) : 0;
	const bed = dim(body.stone, 0.42);
	for (let i = 0; i < n; i++) {
		const [a, b] = [at((i + gap) / n), at((i + 1 - gap) / n)];
		// Every other stone reaches further into the wall, as they are bonded.
		const reach = i % 2 && c.detail ? 1 : 0.86;
		const outer = (e: typeof a): V2 => [
			e.p[0] + e.out[0] * e.high * reach,
			e.p[1] + e.out[1] * e.high * reach
		];
		const v = Math.sin(i * 12.9898 + arch.from * 78.233) * 43758.5453;
		const tone = dim(body.stone, 1.0 + 0.24 * (v - Math.floor(v) - 0.5));
		const proud = 0.07;
		const flat = [a.p, b.p, outer(b), outer(a)].map(([x, y]): V3 => [along(x), y, proud]);
		// On the left side the bridge runs the other way, and so do the corners.
		const mirrored = along(1) < along(0);
		c.flat(mirrored ? flat.reverse() : flat, tone);
		if (!c.detail) continue;
		// What shows in the joints: mortar in the shade of its two stones.
		const [l, r] = [at(i / n), at((i + 1) / n)];
		const back = [l.p, r.p, outer(r), outer(l)].map(([x, y]): V3 => [along(x), y, proud * 0.35]);
		c.flat(mirrored ? back.reverse() : back, bed);
		const [p, q] = [outer(a), outer(b)];
		const edge: V3[] = [
			[along(p[0]), p[1], proud],
			[along(q[0]), q[1], proud],
			[along(q[0]), q[1], 0],
			[along(p[0]), p[1], 0]
		];
		c.flat(mirrored ? edge.reverse() : edge, tone);
	}
}

/**
 * What rain and river do to a face of stone: dark tongues under the ledge, and a wet foot. They are
 * laid over the wall in its own stone, so only the shade changes and no edge of them can be seen.
 */
function weather(c: Clay, body: Body, along: (x: number) => number, side: 1 | -1): void {
	const { long, wide, arches, foot, lip = 0 } = body;
	const water = foot + 4;
	const over = 0.012;
	const chance = (i: number) => {
		const v = Math.sin(i * 12.9898 + long * 4.1414 + side * 7.77) * 43758.5453;
		return v - Math.floor(v);
	};
	const under = (x: number) => {
		const arch = arches.find((a) => x > a.from - 0.4 && x < a.to + 0.4);
		if (!arch) return water - 1;
		const half = (arch.to - arch.from) / 2;
		const t = Math.min(Math.abs(x - arch.from - half) / half, 1);
		return arch.spring + (arch.crown - arch.spring) * (1 - t * t) + (body.ring?.[1] ?? 0.2);
	};
	const tongue = (x: number, w: number, high: number, dark: number) => {
		const top = body.level(x, (side * wide) / 2) - lip;
		const low = Math.max(top - high, under(x - w), under(x + w), under(x));
		if (top - low < 0.25) return;
		for (const s of [-1, 1]) {
			const [a, b] = [along(x), along(x) + s * w];
			const quad: V3[] = [
				[Math.min(a, b), low, over],
				[Math.max(a, b), low, over],
				[Math.max(a, b), top, over],
				[Math.min(a, b), top, over]
			];
			c.flat(quad, body.stone, { shade: s > 0 ? [1, 1, 1, dark] : [1, 1, dark, 1] });
		}
	};
	for (let x = 1.5, i = 0; x < long - 1.5; x += 0.7 + 2.6 * chance(i), i++)
		tongue(
			x,
			0.25 + 0.6 * chance(i + 500),
			0.8 + 3 * chance(i + 900),
			0.32 + 0.4 * chance(i + 300)
		);
	// The banks' ends and the piers stand in the river: dark at the waterline, dry a metre above.
	const solid = [0, ...arches.flatMap((a) => [a.from, a.to]), long];
	for (let i = 0; i < solid.length; i += 2) {
		const [a, b] = [along(solid[i]!), along(solid[i + 1]!)].sort((p, q) => p - q) as V2;
		if (b - a < 0.3) continue;
		const band = (y0: number, y1: number, s0: number, s1: number) =>
			c.flat(
				[
					[a, y0, over],
					[b, y0, over],
					[b, y1, over],
					[a, y1, over]
				],
				body.stone,
				{
					shade: [s0, s0, s1, s1]
				}
			);
		band(water - 1.5, water + 0.25, 0.3, 0.34);
		band(water + 0.25, water + 1.3, 0.34, 1);
	}
}

/** Both faces, all vaults and the insides of the piers. */
export function span(c: Clay, body: Body): void {
	bothSides(c, body, (along, side) => {
		const points = faceOf(c, body, (side * body.wide) / 2).map(([x, y]): V2 => [along(x), y]);
		sheet(c, side > 0 ? points : points.reverse(), [], body.stone);
		if (body.ring) for (const arch of body.arches) wedges(c, body, arch, along);
		if (c.detail) weather(c, body, along, side);
	});
	for (const arch of body.arches) vault(c, body, arch);
	for (const [x, way] of [
		[0, -1],
		[body.long, 1]
	] as const) {
		const [l, r, lip] = [-body.wide / 2, body.wide / 2, body.lip ?? 0];
		const end: V3[] = [
			[x, body.foot, r],
			[x, body.foot, l],
			[x, body.level(x, l) - lip, l],
			[x, body.level(x, r) - lip, r]
		];
		c.flat(way > 0 ? end : end.reverse(), body.stone);
	}
}

/** The cap of a pier's nose from its rim to its top: how much of its size is left, and how high. */
const DOME: readonly V2[] = [
	[1, 0],
	[0.84, 0.42],
	[0.48, 0.8]
];

/**
 * The nose of a pier that splits the current: half round or pointed, with a sloping cap, on both
 * sides of the bridge.
 */
export function cutwater(
	c: Clay,
	body: Body,
	[from, to]: readonly [number, number],
	{
		top,
		reach,
		cap = 0.8,
		point = false
	}: { top: number; reach: number; cap?: number; point?: boolean },
	skin = body.stone
): void {
	const half = (to - from) / 2;
	const n = point ? 2 : c.detail ? 10 : 4;
	bothSides(c, body, (along) => {
		const mid = along((from + to) / 2);
		const ring = Array.from({ length: n + 1 }, (_, i): V2 => {
			const a = Math.PI * (1 - i / n);
			return [mid + Math.cos(a) * half, Math.sin(a) * reach];
		});
		for (let i = 0; i < n; i++) {
			const [a, b] = [ring[i]!, ring[i + 1]!];
			const round = (p: V2): V3 => [(p[0] - mid) / half, 0, p[1] / reach + 1e-3];
			c.flat(
				[
					[a[0], body.foot, a[1]],
					[b[0], body.foot, b[1]],
					[b[0], top, b[1]],
					[a[0], top, a[1]]
				],
				skin,
				point ? {} : { normals: [round(a), round(b), round(b), round(a)] }
			);
			// The cap is a flat dome that ends against the face.
			DOME.forEach(([q, h], k) => {
				const [q1, h1] = DOME[k + 1] ?? [0, 1];
				const at = (p: V2, r: number, y: number): V3 => [mid + (p[0] - mid) * r, y, p[1] * r];
				const [y0, y1] = [top + cap * h, top + cap * h1];
				const quad = [at(a, q, y0), at(b, q, y0), at(b, q1, y1), at(a, q1, y1)];
				c.flat(q1 ? quad : quad.slice(0, 3), skin);
			});
		}
	});
}
