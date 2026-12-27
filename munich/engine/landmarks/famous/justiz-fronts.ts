// The fronts of the Justizpalast: a granite foot, a ground floor of rough blocks, three storeys
// held together by one tall order on the parts that step forward, and strips of stone between.
import type { Clay, V2 } from '../kit/clay';
import { entablature, pilaster } from '../kit/classic';
import { column, figure } from '../kit/ornament';
import { box, cornice, ledge } from '../kit/shapes';
import { OAK, skin, type Skin } from '../kit/skins';
import { stain } from './kit-cloth';
import { herm, hood, obelisk, run, soffit } from './kit-justiz';
import { archway, type Gate, rail, storey } from './kit-storey';

export const GRANITE = skin('ashlar', 0x86847e);
export const RUSTIC = skin('rustic', 0xc3b9a3);
export const STONE = skin('ashlar', 0xd0c7b2);
export const TRIM = skin('plain', 0xd6cdb9);
export const IRON = skin('plain', 0x2a2d2c);
/** Glass with a light behind it that burns all night. */
const LAMP = skin('panes', 0xffd9a0);
const COURT = skin('plaster', 0xcfc6b0);
const WOOD = skin('plain', 0xd9d3c4);

/** Metres over the ground: the foot, the ground floor, the order, the beam and the parapet. */
export const LEVEL = {
	bed: -2.6,
	foot: 1.3,
	belt: 6.8,
	order: 7.8,
	beam: 20.5,
	eaves: 22.8,
	rail: 24.1
};
/** Sill and height of the windows of each storey, from the ground floor up. */
export const ROWS = [
	[2.3, 3.2],
	[8.9, 2.9],
	[13.2, 3.1],
	[17.7, 2.1]
] as const;

export type Post = { x: number; kind: 'column' | 'pilaster' | 'strip'; on?: 'figure' | 'needle' };
export type Front = {
	/** Metres along the wall to the middle of every axis, and how wide its windows are. */
	axes: readonly number[];
	wide?: number;
	posts: readonly Post[];
	/** How far this piece stands before the wall it belongs to. */
	proud?: number;
	doors?: readonly number[];
	/** Where the doors begin, and how high the pavement lies before them. */
	sill?: number;
	pavement?: number;
	gate?: Gate;
	/** The roof begins at the eaves, without a balustrade before it. */
	quiet?: boolean;
	/** The gables over the windows of the second floor. */
	hoods?: readonly ('bent' | 'point')[];
};

export const evenly = (n: number, w: number, edge = 0): number[] =>
	Array.from({ length: n }, (_, i) => edge + ((i + 0.5) * (w - 2 * edge)) / n);

/** Steps up to a door, and a lamp on a bracket at each side of it. */
export function entrance(c: Clay, x: number, w: number, low: number, sill: number): void {
	if (!c.detail) return;
	const n = Math.max(Math.round((sill - low) / 0.17), 1);
	const { bed } = LEVEL;
	for (let i = 0; i < n; i++) {
		const [y, out] = [low + ((sill - low) * (i + 1)) / n, 0.9 + (n - 1 - i) * 0.34];
		box(c, [x, bed, out / 2], [w + 1.2 + (n - i) * 0.3, y - bed, out], GRANITE, 'n down');
	}
	for (const s of [1, -1]) {
		const at = x + s * (w / 2 + 0.85);
		box(c, [at, sill + 2.5, 0.3], [0.06, 0.06, 0.6], IRON, 'n s');
		box(c, [at, sill + 2.55, 0.55], [0.3, 0.5, 0.3], LAMP, 'down');
		box(c, [at, sill + 3.05, 0.55], [0.4, 0.1, 0.4], IRON, 'n down');
	}
}

/** The ground floor, with its gateway and doors cut out of the row of windows. */
function low(c: Clay, w: number, f: Front): void {
	const { bed, foot, belt } = LEVEL;
	const [y, h] = ROWS[0];
	const cuts = [
		...(f.gate ? [{ ...f.gate, through: true }] : []),
		...(f.doors ?? []).map((i) => ({
			x: f.axes[i]!,
			w: 2.4,
			h: 5.4 - (f.sill ?? 0),
			through: false
		}))
	].sort((a, b) => a.x - b.x);
	const window = {
		y,
		h,
		w: Math.min(f.wide ?? 1.7, 2),
		head: 'round',
		frame: RUSTIC,
		wood: WOOD
	} as const;
	let from = 0;
	const windows = (to: number) => {
		const x = f.axes.filter((a) => a > from + 1.2 && a < to - 1.2);
		storey(c, [from, bed, to, belt], { ...window, x, deep: 0.5, rim: 0 }, RUSTIC);
		if (!c.detail) return;
		box(c, [(from + to) / 2, bed, 0.13], [to - from, foot - bed, 0.26], GRANITE, 'n e w down');
		for (const a of x) {
			box(c, [a, y + h - 0.1, 0.17], [0.46, 0.8, 0.34], TRIM, 'n down');
			box(c, [a, 0.3, 0.21], [1.2, 0.6, 0.12], IRON, 'n e w down');
		}
	};
	for (const { x, w: wide, h: tall, through } of cuts) {
		const [a, b] = [x - wide / 2 - 0.5, x + wide / 2 + 0.5];
		windows(a);
		const door = { x: [x], y: f.sill ?? 0, w: wide, h: tall, head: 'round', deep: 0.9 } as const;
		if (through) archway(c, [a, b], [bed, belt], { x, w: wide, h: tall }, RUSTIC);
		else storey(c, [a, bed, b, belt], { ...door, glass: OAK, rim: 0.3 }, RUSTIC);
		if (!through) entrance(c, x, wide, f.pavement ?? 0, f.sill ?? 0);
		from = b;
	}
	windows(w);
}

/** The whole wall of a stretch in one piece, for the skyline. */
const blank = (c: Clay, w: number, y0: number, y1: number, skin: Skin) =>
	storey(c, [0, y0, w, y1], { x: [], y: y0, w: 1, h: 1 }, skin);

function high(c: Clay, w: number, f: Front): void {
	const { belt, beam } = LEVEL;
	const wide = f.wide ?? 1.7;
	// Without the deep beam of the orders the wall itself goes up to the eaves.
	const top = f.quiet || !c.detail ? LEVEL.eaves : beam;
	const cuts = [belt, 12.5, 16.9, top];
	if (!c.detail) blank(c, w, belt, top, STONE);
	for (let k = 1; k < 4; k++) {
		const [y, h] = ROWS[k]!;
		const rim = k === 1 ? 0.26 : 0.2;
		const row = {
			x: f.axes,
			y,
			h,
			w: wide,
			frame: TRIM,
			rim,
			sill: k === 3,
			bare: true,
			wood: WOOD
		};
		storey(c, [0, cuts[k - 1]!, w, cuts[k]!], row, STONE);
	}
	if (!c.detail) return;
	f.axes.forEach((x, i) => {
		const [[y1, h1], [y2, h2]] = [ROWS[1], ROWS[2]];
		hood(c, x, y1 + h1 + 0.3, wide + 0.7, 'flat', TRIM);
		hood(c, x, y2 + h2 + 0.25, wide + 1.3, f.hoods?.[i] ?? (i % 2 ? 'point' : 'bent'), TRIM);
		for (const s of [1, -1]) {
			const side = x + s * (wide / 2 + 0.42);
			// The plain wings in the side streets have strips where the show fronts have herms.
			if (f.quiet) box(c, [side, y2 - 0.1, 0.08], [0.36, h2 + 0.35, 0.16], TRIM, 'n up down');
			else herm(c, [side, y2 - 0.1, 0.1], h2 + 0.35, TRIM);
		}
		box(c, [x, y2 - 0.5, 0.17], [wide + 1.5, 0.4, 0.34], TRIM, 'n');
		// Rain runs off both ends of the sills and leaves its tracks; soot gathers under the ledges.
		const half = wide / 2 + 0.58;
		for (const s of f.quiet ? [] : [x - half - 0.2, x + half - 0.2])
			stain(c, [s, s + 0.4], [y2 - 2.2, y2 - 0.5], STONE, 0.84, 1);
	});
	stain(c, [0, w], [top - 1.3, top - 0.02], STONE, 0.74);
	stain(c, [0, w], [belt - 1, belt - 0.02], RUSTIC, 0.76);
}

/** The beam over the order, down to a few triangles for the skyline. */
export function beam(c: Clay, w: number, proud: number, out = 0.95, teeth = true): void {
	const { beam: y, eaves } = LEVEL;
	const h = eaves - y;
	if (c.detail && !teeth) {
		run(c, [0, w], y, ledge(0.14, h * 0.2), TRIM, proud);
		run(c, [0, w], y + h * 0.55, cornice(out, h * 0.45), TRIM, proud);
		return;
	}
	if (c.detail) {
		entablature(c, [0, w], y, h, out, TRIM, proud);
		if (proud > 0.05) soffit(c, w, y, proud + 0.06, TRIM);
		return;
	}
	const reach = proud + out;
	const rough: V2[] = [
		[proud, h * 0.6],
		[reach, h * 0.75],
		[reach, h]
	];
	run(c, [-reach, w + reach], y, rough, TRIM);
}

/** How far the beam stands out over each kind of post. */
const PROUD = { column: 0.78, pilaster: 0.3, strip: 0.06 } as const;

function posts(c: Clay, f: Front): void {
	const { order, beam: y, belt, bed } = LEVEL;
	for (const { x, kind } of f.posts) {
		if (!c.detail) {
			// From afar a strip is lost against the wall; a pilaster and a column are one face each.
			const d = kind === 'column' ? 1 : 0.3;
			if (kind !== 'strip') box(c, [x, order, d / 2], [1.1, y - order, d], TRIM, 'n e w up down');
		} else if (kind === 'column') {
			box(c, [x, belt, 0.6], [1.7, order - belt + 1, 1.5], TRIM, 'n down');
			column(c, [x, order + 1, 0.62], 0.57, y - order - 1, TRIM, 'leafed');
			box(c, [x, bed, 0.35], [1.5, belt - bed, 0.9], RUSTIC, 'n up down');
		} else if (kind === 'strip')
			box(c, [x, order, 0.06], [0.85, y - order, 0.12], STONE, 'n up down');
		else {
			pilaster(c, x, order, 1.15, y - order, 0.3, TRIM);
			box(c, [x, bed, 0.14], [1.4, belt - bed, 0.28], RUSTIC, 'n up down');
		}
	}
}

/** One stretch of the outside from (0,0) to (w,0), looking along +z. */
export function front(c: Clay, w: number, f: Front): void {
	const { belt, order, eaves } = LEVEL;
	const kind = f.posts.some((p) => p.kind === 'column')
		? 'column'
		: f.posts.some((p) => p.kind === 'pilaster')
			? 'pilaster'
			: 'strip';
	const out = PROUD[kind];
	low(c, w, f);
	high(c, w, f);
	if (f.proud) cheeks(c, w, f.proud);
	const step: V2[] = c.detail
		? cornice(0.4, order - belt)
		: [
				[0.4, 0.4],
				[0.4, order - belt]
			];
	run(c, [0, w], belt, step, TRIM);
	posts(c, f);
	beam(c, w, out, 0.95, !f.quiet);
	if (f.quiet) return;
	c.at(0, 0, out - 0.1, 0, () => {
		rail(c, w, eaves, LEVEL.rail - eaves, TRIM);
		for (const { x, on } of f.posts) {
			if (c.detail) box(c, [x, eaves, -0.2], [0.9, LEVEL.rail - eaves + 0.15, 0.7], TRIM, 'down');
			if (on === 'figure') figure(c, [x, LEVEL.rail + 0.1, -0.2], 3, TRIM);
			if (on === 'needle') obelisk(c, [x, LEVEL.rail + 0.1, -0.35], 0.75, 5.2, TRIM);
		}
	});
}

/** The two short sides of a piece that stands before the wall. */
function cheeks(c: Clay, w: number, d: number): void {
	const { bed, belt, beam: y, eaves } = LEVEL;
	const parts: [number, number, Skin][] = c.detail
		? [
				[bed, belt, RUSTIC],
				[belt, y, STONE]
			]
		: [[bed, eaves, STONE]];
	for (const [low, high, skin] of parts) {
		c.flat(
			[
				[0, low, -d],
				[0, low, 0],
				[0, high, 0],
				[0, high, -d]
			],
			skin
		);
		c.flat(
			[
				[w, low, 0],
				[w, low, -d],
				[w, high, -d],
				[w, high, 0]
			],
			skin
		);
	}
}

/** The same house towards its courts: plaster, plain frames, a plain eaves. */
export function court(c: Clay, w: number, n: number, gate?: Gate): void {
	const { bed, belt, eaves } = LEVEL;
	const axes = evenly(n, w);
	const row = { frame: TRIM, rim: 0, w: 1.6, bare: true };
	const parts: [number, number][] = [[0, w]];
	if (gate) {
		const [a, b] = [gate.x - gate.w / 2 - 0.5, gate.x + gate.w / 2 + 0.5];
		parts.splice(0, 1, [0, a], [b, w]);
		// From here the passage is lined all the way to the wall on the street.
		archway(c, [a, b], [bed, belt], { ...gate, deep: 13.4 }, COURT);
	}
	for (const [a, b] of parts) {
		const x = axes.filter((v) => v > a + 1 && v < b - 1);
		storey(
			c,
			[a, bed, b, belt],
			{ ...row, x: c.detail ? x : [], y: 2.3, h: 3, bare: false },
			COURT
		);
	}
	if (!c.detail) blank(c, w, belt, eaves, COURT);
	const cuts = [belt, 12.5, 16.9, eaves];
	for (let k = 1; k < 4; k++) {
		const [y, h] = ROWS[k]!;
		const x = c.detail || k > 1 ? axes : [];
		storey(c, [0, cuts[k - 1]!, w, cuts[k]!], { ...row, x, y, h }, COURT);
	}
	if (!c.detail) return;
	run(c, [0, w], eaves - 0.7, cornice(0.5, 0.7), TRIM);
	run(c, [0, w], belt - 0.2, ledge(0.16, 0.34), TRIM);
}
