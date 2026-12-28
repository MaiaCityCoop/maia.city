// The body of the viaduct at Candidplatz: a ramp between walls, a slab on painted columns, and the
// mouth of the tunnel in the bank. One mesh, written straight in the city's metres.
import type { HeightAt } from '../../city/height';
import type { Clay, V2, V3 } from '../landmarks/kit/clay';
import { lathe } from '../landmarks/kit/shapes';
import { DARK, dim, type Skin, skin } from '../landmarks/kit/skins';
import { made } from '../render/queue';
import { lamp } from '../riverside/bridges/rail';
import {
	APART,
	at,
	COLUMNS,
	DEEP,
	HALF,
	LINE,
	LONG,
	level,
	MOUTH,
	RAMP,
	ROAD,
	THICK
} from './plan';

const CONCRETE = skin('plaster', 0xa7a59c);
const ASPHALT = skin('plain', 0x4b4a48);
const PAINT = skin('plain', 0xcfcec8);
/** Every pair of columns was given to another painter; here each has two plain colours. */
const PAINTED: readonly (readonly [number, number])[] = [
	[0x7a9a8c, 0xc9b26a],
	[0xb0624c, 0x5a7894],
	[0x8a8f5a, 0xd0c8b0],
	[0x5f7f9f, 0xb98a4e],
	[0x9a5f6d, 0x89a29a]
];

/** What one cuts across the road, from the left foot of the slab over the top to the right one. */
const OVER: readonly { a: V2; b: V2; skin: Skin }[] = [
	{ a: [-HALF, -0.5], b: [-HALF, 0.95], skin: CONCRETE },
	{ a: [-HALF, 0.95], b: [-ROAD, 0.95], skin: CONCRETE },
	{ a: [-ROAD, 0.95], b: [-ROAD, 0], skin: CONCRETE },
	{ a: [-ROAD, 0], b: [-0.35, 0], skin: ASPHALT },
	{ a: [-0.35, 0], b: [-0.18, 0.85], skin: CONCRETE },
	{ a: [-0.18, 0.85], b: [0.18, 0.85], skin: CONCRETE },
	{ a: [0.18, 0.85], b: [0.35, 0], skin: CONCRETE },
	{ a: [0.35, 0], b: [ROAD, 0], skin: ASPHALT },
	{ a: [ROAD, 0], b: [ROAD, 0.95], skin: CONCRETE },
	{ a: [ROAD, 0.95], b: [HALF, 0.95], skin: CONCRETE },
	{ a: [HALF, 0.95], b: [HALF, -0.5], skin: CONCRETE }
];
const UNDER: readonly { a: V2; b: V2; skin: Skin }[] = [
	{ a: [HALF, -0.5], b: [6.8, -DEEP], skin: dim(CONCRETE, 0.72) },
	{ a: [6.8, -DEEP], b: [-6.8, -DEEP], skin: dim(CONCRETE, 0.6) },
	{ a: [-6.8, -DEEP], b: [-HALF, -0.5], skin: dim(CONCRETE, 0.72) }
];
/** Edge lines, and the dashes between two lanes: metres from the middle, and whether broken. */
const LINES: readonly [off: number, dashed: boolean][] = [
	[-8.3, false],
	[-4.5, true],
	[-0.8, false],
	[0.8, false],
	[4.5, true],
	[8.3, false]
];

const place = (land: HeightAt, s: number, v: number, up: number): V3 => {
	const [x, z] = at(s, v);
	return [x, level(land, s) + up, z];
};

/** One piece of a strip that runs along the road, `a` left of `b` as one looks along its face. */
function strip(c: Clay, land: HeightAt, [p, q]: V2, a: V2, b: V2, skin: Skin): void {
	c.flat(
		[
			place(land, p, a[0], a[1]),
			place(land, p, b[0], b[1]),
			place(land, q, b[0], b[1]),
			place(land, q, a[0], a[1])
		],
		skin
	);
}

/** The two walls that hold the ramp, down into the ground. */
function walls(c: Clay, land: HeightAt, p: number, q: number): void {
	for (const side of [-1, 1]) {
		const foot = (s: number): V3 => {
			const [x, z] = at(s, side * HALF);
			return [x, Math.min(land(x, z), level(land, s)) - 0.6, z];
		};
		const top = (s: number) => place(land, s, side * HALF, -0.5);
		const ring = [foot(p), foot(q), top(q), top(p)];
		c.flat(side > 0 ? ring : ring.reverse(), dim(CONCRETE, 0.92));
	}
}

function columns(c: Clay, land: HeightAt): void {
	COLUMNS.forEach((s, i) => {
		const pair = PAINTED[i % PAINTED.length]!;
		[-APART, APART].forEach((v, k) => {
			const [x, z] = at(s, v);
			const foot = land(x, z);
			const high = level(land, s) - DEEP + 0.05 - foot;
			const band = high * (0.45 + 0.15 * ((i + k) % 3));
			const sides = c.detail ? 18 : 8;
			const round = (a: number, b: number, skin: Skin) =>
				lathe(
					c,
					[
						[THICK, a],
						[THICK, b]
					],
					skin,
					{ sides }
				);
			c.at(x, foot, z, 0, () => {
				round(-0.6, band, skin('plaster', pair[k]!));
				round(band, high, skin('plaster', pair[1 - k]!));
			});
		});
		// A beam across lies on both and carries the slab.
		const beam = (v: number, u: number, up: number) => place(land, s + u, v, up);
		const [w, d, top] = [APART + 0.95, 0.8, -DEEP + 0.3];
		for (const way of [-1, 1]) {
			const ring = [
				beam(-w, way * d, top - 0.9),
				beam(w, way * d, top - 0.9),
				beam(w, way * d, top),
				beam(-w, way * d, top)
			];
			c.flat(way < 0 ? ring : ring.reverse(), CONCRETE);
			const end = [
				beam(way * w, -d, top - 0.9),
				beam(way * w, d, top - 0.9),
				beam(way * w, d, top),
				beam(way * w, -d, top)
			];
			c.flat(way > 0 ? end : end.reverse(), CONCRETE);
		}
		c.flat(
			[
				beam(-w, -d, top - 0.9),
				beam(-w, d, top - 0.9),
				beam(w, d, top - 0.9),
				beam(w, -d, top - 0.9)
			],
			dim(CONCRETE, 0.7)
		);
	});
}

/** The frame of concrete in the bank with two dark openings, one for each way. */
function mouth(c: Clay, land: HeightAt): void {
	const { deep, high, roof } = MOUTH;
	const [from, to] = [LONG - deep, LONG];
	const p = (s: number, v: number, up: number) => place(land, s, v, up);
	const top = high + roof;
	const front = (a: number, b: number, low: number, up: number, skin: Skin, s = from) =>
		c.flat([p(s, a, low), p(s, b, low), p(s, b, up), p(s, a, up)], skin);
	front(-HALF - 0.6, -ROAD, -3, top, CONCRETE);
	front(ROAD, HALF + 0.6, -3, top, CONCRETE);
	front(-0.5, 0.5, -0.1, high, CONCRETE);
	front(-ROAD, ROAD, high, top, CONCRETE);
	for (const [a, b] of [
		[-ROAD, -0.5],
		[0.5, ROAD]
	] as const) {
		front(a, b, 0, high, DARK, from + 6);
		c.flat([p(from, a, 0), p(from, b, 0), p(from + 6, b, 0), p(from + 6, a, 0)], ASPHALT);
		c.flat(
			[p(from, a, 0), p(from + 6, a, 0), p(from + 6, a, high), p(from, a, high)],
			dim(CONCRETE, 0.6)
		);
		c.flat(
			[p(from + 6, b, 0), p(from, b, 0), p(from, b, high), p(from + 6, b, high)],
			dim(CONCRETE, 0.6)
		);
		c.flat(
			[p(from, a, high), p(from + 6, a, high), p(from + 6, b, high), p(from, b, high)],
			dim(CONCRETE, 0.35)
		);
	}
	const w = HALF + 0.6;
	c.flat([p(from, -w, top), p(from, w, top), p(to, w, top), p(to, -w, top)], CONCRETE);
	c.flat([p(from, w, -3), p(to, w, -3), p(to, w, top), p(from, w, top)], CONCRETE);
	c.flat([p(to, -w, -3), p(from, -w, -3), p(from, -w, top), p(to, -w, top)], CONCRETE);
	c.flat([p(to, w, -3), p(to, -w, -3), p(to, -w, top), p(to, w, top)], CONCRETE);
}

/** The whole of it, in pieces: somebody may be on the way to it while it is made. */
export function* raising(c: Clay, land: HeightAt): Generator<void, void> {
	const end = LONG - MOUTH.deep;
	const stops = [...LINE.map((p) => p.s).filter((s) => s < end - 0.5), end];
	for (let i = 1; i < stops.length; i++) {
		const span: V2 = [stops[i - 1]!, stops[i]!];
		for (const { a, b, skin } of OVER) strip(c, land, span, a, b, skin);
		if (span[1] > RAMP) for (const { a, b, skin } of UNDER) strip(c, land, span, a, b, skin);
		if (span[0] < RAMP) walls(c, land, ...span);
		for (const [off, dashed] of LINES)
			if (!dashed || i % 2) strip(c, land, span, [off - 0.07, 0.015], [off + 0.07, 0.015], PAINT);
		if (!(i % 16)) yield;
	}
	columns(c, land);
	yield;
	mouth(c, land);
	c.flood = { ground: -4, reach: 1, level: 0 };
	for (let s = 30; s < end; s += 34) {
		const { ux, uz } = LINE[Math.round(s / 4)]!;
		lamp(c, place(land, s, 0, 0.85), 'mast', Math.atan2(uz, ux));
	}
}

export const viaduct = (c: Clay, land: HeightAt): void => made(raising(c, land));
