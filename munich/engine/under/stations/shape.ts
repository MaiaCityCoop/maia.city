// Shapes of a station from its baked plan, in the room's own metres: floors with holes, walls with
// openings where two spaces meet, and the shafts of the stairs.
import { type BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { Pt } from '../../../city/geo';
import { within } from '../../../city/outlines';
import type { V2, V3 } from '../../rooms/contract';
import { Sheet } from '../../rooms/shapes';
import type { Area, Cell, Well } from '../plan';

/** From the city to the room and back, on the plan. */
export type Turn = { at(p: Pt): V2; back(p: V2): Pt; way(d: Pt): V2 };

export function turnOf(centre: Pt, heading: number): Turn {
	const [s, c] = [Math.sin((heading * Math.PI) / 180), Math.cos((heading * Math.PI) / 180)];
	const way = ([x, z]: Pt): V2 => [x * c + z * s, z * c - x * s];
	return {
		way,
		at: ([x, z]) => way([x - centre[0], z - centre[1]]),
		back: ([x, z]) => [centre[0] + x * c - z * s, centre[1] + x * s + z * c]
	};
}

const vectors = (ring: readonly V2[]) => ring.map((p) => new Vector2(...p));

/** Level pieces with their holes, facing up or down. */
export function flat(
	sheet: Sheet,
	areas: readonly Area[],
	turn: Turn,
	y: number,
	up = true
): Sheet {
	for (const { ring, holes } of areas) {
		const rings = [ring, ...holes].map((r) => r.map(turn.at));
		const cuts = ShapeUtils.triangulateShape(vectors(rings[0]!), rings.slice(1).map(vectors));
		const all = rings.flat();
		const turned = cuts.map(([a, b, c]) => {
			const [p, q, r] = [all[a!]!, all[b!]!, all[c!]!];
			const over = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
			// Seen from above, x to the right and z down the page: clockwise faces up.
			return over < 0 === up ? [a!, b!, c!] : [a!, c!, b!];
		});
		sheet.face(
			all.map(([x, z]): V3 => [x, y, z]),
			all.map(([x, z]): V2 => [x, -z]),
			turned
		);
	}
	return sheet;
}

/** An upright piece from a to b; it faces to the right of that way, seen from above. */
export function upright(sheet: Sheet, a: V2, b: V2, low: V2, high: V2, along = 0): void {
	const far = along + Math.hypot(b[0] - a[0], b[1] - a[1]);
	sheet.face(
		[
			[a[0], low[0], a[1]],
			[b[0], low[1], b[1]],
			[b[0], high[1], b[1]],
			[a[0], high[0], a[1]]
		],
		[
			[along, low[0]],
			[far, low[1]],
			[far, high[1]],
			[along, high[0]]
		]
	);
}

const area = (ring: readonly V2[]) => ShapeUtils.area(vectors(ring));

export type Side = { a: V2; b: V2; along: number; low: number; high: number };

/** The walls of a cell as pieces of at most a metre; left out where another space goes on. */
export function sidesOf(cell: Cell, others: readonly Cell[], turn: Turn): Side[] {
	const out: Side[] = [];
	for (const raw of [cell.area.ring, ...cell.area.holes]) {
		const ring = raw.map(turn.at);
		// The way round that has the space on its right.
		const outer = raw === cell.area.ring;
		if (area(ring) > 0 !== outer) ring.reverse();
		let along = 0;
		ring.forEach((a, i) => {
			const b = ring[(i + 1) % ring.length]!;
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const n = Math.max(1, Math.round(long));
			for (let k = 0; k < n; k++) {
				const at = (t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
				const [p, q, m] = [at(k / n), at((k + 1) / n), at((k + 0.5) / n)];
				const out2: V2 = [
					m[0] + ((b[1] - a[1]) / long) * 0.12,
					m[1] - ((b[0] - a[0]) / long) * 0.12
				];
				const next = turn.back(out2);
				const open = others.find(
					(o) => within(o.area.ring, ...next) && !o.area.holes.some((h) => within(h, ...next))
				);
				if (open && open.high >= cell.high - 0.02) continue;
				out.push({
					a: p,
					b: q,
					along: along + (k * long) / n,
					low: open?.high ?? 0,
					high: cell.high
				});
			}
			along += long;
		});
	}
	return out;
}

/** The well's own frame in the room: its foot, its way up and to the right of it. */
export function wellFrame(w: Well, turn: Turn, y: number) {
	const [a, b] = [turn.at([w.low[0], w.low[2]]), turn.at([w.high[0], w.high[2]])];
	const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const up: V2 = [(b[0] - a[0]) / run, (b[1] - a[1]) / run];
	const slope = (w.high[1] - w.low[1]) / run;
	const at = (along: number, aside: number): V2 => [
		a[0] + up[0] * along - up[1] * aside,
		a[1] + up[1] * along + up[0] * aside
	];
	return { at, up, run, slope, low: w.low[1] - y, high: w.high[1] - y };
}

type Frame = ReturnType<typeof wellFrame>;

/**
 * What is left of a wall beside the steps. A hall's outline may end before its stairs have climbed
 * through the ceiling, and its wall then stood across the way out.
 */
export function offSteps(side: Side, wells: readonly Well[], turn: Turn, y: number): Side[] {
	let left = [side];
	for (const w of wells) {
		const { at, up } = wellFrame(w, turn, y);
		const foot = at(0, 0);
		const local = ([x, z]: V2): V2 => {
			const [dx, dz] = [x - foot[0], z - foot[1]];
			return [dx * up[0] + dz * up[1], dz * up[0] - dx * up[1]];
		};
		const half = w.wide / 2 - 0.02;
		left = left.flatMap((s) => {
			const [p, q] = [local(s.a), local(s.b)];
			let [from, to] = [0, 1];
			for (const [i, low, high] of [
				[0, -0.3, w.closes + 0.05] as const,
				[1, -half, half] as const
			]) {
				const way = q[i] - p[i];
				if (Math.abs(way) < 1e-6) {
					if (p[i] <= low || p[i] >= high) return [s];
					continue;
				}
				const [t0, t1] = [(low - p[i]) / way, (high - p[i]) / way];
				[from, to] = [Math.max(from, Math.min(t0, t1)), Math.min(to, Math.max(t0, t1))];
			}
			if (to - from < 1e-4) return [s];
			const [dx, dz] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
			const long = Math.hypot(dx, dz);
			const on = (t: number): V2 => [s.a[0] + dx * t, s.a[1] + dz * t];
			const rest: Side[] = [];
			if (from > 0.01) rest.push({ ...s, b: on(from) });
			if (to < 0.99) rest.push({ ...s, a: on(to), along: s.along + long * to });
			return rest;
		});
	}
	return left;
}

/** Free height over the steps, and the thickness of a floor, as in bake/under/wells.ts. */
export const CLEAR = 2.35;

/** How far the lining of a stairwell reaches up behind the granite wall that stands round it. */
const COLLAR = 0.7;
/**
 * The edge of the hole in the pavement: the pavement rises and falls along it, and wherever it lies
 * higher than the last step one saw the sky between the two. A hair wider than the shaft, so that
 * it stands behind the granite's own face.
 */
function collar(
	sheet: Sheet,
	at: (along: number, aside: number) => V2,
	hole: number,
	run: number,
	half: number,
	[low, high]: V2
): void {
	const [wide, top]: V2 = [half + 0.012, high + COLLAR];
	const wall = (a: V2, b: V2, foot: number) => upright(sheet, a, b, [foot, foot], [top, top]);
	wall(at(hole - 0.012, -wide), at(run + 0.02, -wide), high - 0.03);
	wall(at(run + 0.02, wide), at(hole - 0.012, wide), high - 0.03);
	wall(at(hole - 0.012, wide), at(hole - 0.012, -wide), low);
}

/**
 * Beside the first steps the hall may end before its ceiling is reached; there a wall closes the
 * side, or one looks past the stairs into the dark. `inHall` tells where the hall itself goes on.
 */
function sides(sheet: Sheet, frame: Frame, w: Well, tall: number, inHall: (p: V2) => boolean) {
	const { at, slope, low } = frame;
	const n = Math.max(1, Math.round(w.closes / 0.4));
	const foot = (d: number) => Math.max(low + slope * d - 0.3, low - 0.02);
	const high = low + tall + 0.01;
	for (const s of [-1, 1])
		for (let i = 0; i < n; i++) {
			const [d, e] = [(w.closes * i) / n, (w.closes * (i + 1)) / n];
			const half = (s * w.wide) / 2;
			if (inHall(at((d + e) / 2, half + s * 0.15))) continue;
			if (s < 0) upright(sheet, at(d, half), at(e, half), [foot(d), foot(e)], [high, high], d);
			else upright(sheet, at(e, half), at(d, half), [foot(e), foot(d)], [high, high], d);
		}
}

/** Walls and sloping ceiling of a shaft, from the lower ceiling to the upper floor. */
export function shaft(
	w: Well,
	turn: Turn,
	y: number,
	tall: number,
	inHall: (p: V2) => boolean = () => true
): BufferGeometry {
	const frame = wellFrame(w, turn, y);
	const { at, run, slope, low, high } = frame;
	const sheet = new Sheet();
	sides(sheet, frame, w, tall, inHall);
	const half = w.wide / 2;
	const floor = (d: number) => low + slope * d;
	// Beyond the lintel the walls go on up to the pavement, or a corner stays open beside it.
	const roof = (d: number) => Math.min(floor(d) + CLEAR, high);
	const top = (d: number, e: number) => (d > w.hole - 0.01 ? high : roof(e));
	const marks = [...new Set([w.opens, w.closes, w.hole, run])].sort((p, q) => p - q);
	for (let i = 1; i < marks.length; i++) {
		const [d, e] = [marks[i - 1]!, marks[i]!];
		if (e - d < 0.01) continue;
		// Under the lower ceiling the stairs stand free in the hall.
		const foot = (s: number) => Math.max(floor(s) - 0.3, low + tall - 0.01);
		if (top(d, e) > foot(e) + 0.01) {
			const [fd, fe, rd] = [foot(d), foot(e), Math.max(top(d, d), foot(d))];
			upright(sheet, at(d, -half), at(e, -half), [fd, fe], [rd, top(d, e)], d);
			upright(sheet, at(e, half), at(d, half), [fe, fd], [top(d, e), rd], d);
		}
		if (d >= w.hole - 0.01) continue;
		const [p, q, r, s] = [at(d, -half), at(e, -half), at(e, half), at(d, half)];
		const [rd, re] = [Math.max(roof(d), low + tall), Math.max(roof(e), low + tall)];
		sheet.face(
			[
				[p[0], rd, p[1]],
				[q[0], re, q[1]],
				[r[0], re, r[1]],
				[s[0], rd, s[1]]
			],
			[
				[-half, d],
				[-half, e],
				[half, e],
				[half, d]
			]
		);
	}
	const lintel = roof(w.hole) - 0.02;
	if (w.to === 'street') collar(sheet, at, w.hole, run, half, [lintel, high]);
	else upright(sheet, at(w.hole, half), at(w.hole, -half), [lintel, lintel], [high, high]);
	// The edge of the upper floor, seen between two flights as they reach it.
	upright(sheet, at(run, -half), at(run, half), [high - 0.32, high - 0.32], [high, high]);
	// Between the flights and beside them one would look through the earth into the sky.
	const under = (d: number) => Math.max(floor(d) - 0.3, low + 0.004);
	const bend = Math.min(0.3 / slope, run);
	for (const [d, e] of [
		[0, bend],
		[bend, run]
	] as const) {
		const [p, q, r, s] = [at(d, -half), at(d, half), at(e, half), at(e, -half)];
		sheet.face(
			[
				[p[0], under(d), p[1]],
				[q[0], under(d), q[1]],
				[r[0], under(e), r[1]],
				[s[0], under(e), s[1]]
			],
			[
				[-half, d],
				[half, d],
				[half, e],
				[-half, e]
			]
		);
	}
	return sheet.geometry();
}
