// The white paint, in the sizes the German rules (RMS) give it: lane lines, stop lines, zebra
// crossings, the dashed edges of signalled crossings, arrows and cycle signs.
import type { Pt } from '../../../city/geo';
import type { Paths } from '../../../bake/clip';
import { pointOf, rows, type Row } from '../../../bake/source';
import { inCore, type Way } from '../../../bake/streets';
import { drives, inside, type Joints, nearestOn } from './joints';
import { along, bar, lengthOf, quad } from './shapes';
import { LANE } from './widths';

/** Narrow line, wide line, and the painted dash with its gap, in metres. */
export const NARROW = 0.12;
export const WIDE = 0.5;
const DASH = 3;
const GAP = 6;
export type Crossing = {
	at: Pt;
	/** The way the traffic runs. */
	dir: Pt;
	way: Way;
	d: number;
	style: 'zebra' | 'signals' | 'plain';
};
const DEEP = 3.6;

const tagsOf = (row: Row): Record<string, string> => {
	const tags = row.source_tags as [string, string][] | Record<string, string> | null;
	return Array.isArray(tags) ? Object.fromEntries(tags) : (tags ?? {});
};

function styleOf(tags: Record<string, string>): Crossing['style'] {
	if (tags.crossing === 'traffic_signals' || tags['crossing:markings'] === 'dashes')
		return 'signals';
	const zebra = [tags.crossing_ref, tags.crossing, tags['crossing:markings']].includes('zebra');
	return zebra || (tags.crossing === 'uncontrolled' && tags['crossing:markings'] !== 'no')
		? 'zebra'
		: 'plain';
}

/** Every mapped crossing in the centre, on the street it crosses. */
export function crossingsOf(ways: readonly Way[]): Crossing[] {
	const roads = ways.filter((w) => drives(w) && inCore(w.line));
	const out: Crossing[] = [];
	for (const row of rows('infrastructure')) {
		if (row.class !== 'crossing') continue;
		const at = pointOf(row.geometry);
		if (!at || !inCore([at], 0)) continue;
		for (const way of roads) {
			const { d, off, dir } = nearestOn(way.line, at);
			if (off > 0.4 || d < 1 || d > lengthOf(way.line) - 1) continue;
			out.push({ at, dir, way, d, style: styleOf(tagsOf(row)) });
			break;
		}
	}
	return out;
}

const right = ([dx, dz]: Pt): Pt => [-dz, dx];
const off = ([x, z]: Pt, [dx, dz]: Pt, s: number, t = 0): Pt => [
	x + dx * s - dz * t,
	z + dz * s + dx * t
];

function lanes(way: Way, clear: [number, number][]): Paths {
	const out: Paths = [];
	const each = Math.min(LANE, way.width / way.lanes);
	for (let i = 1; i < way.lanes; i++) {
		const side = (i - way.lanes / 2) * each;
		const middle = !way.oneway && i === way.lanes / 2;
		// Four lanes are parted by a line nobody may cross; other lines are dashed.
		const [dash, step] = middle && way.lanes > 2 ? [2, 2] : [DASH, DASH + GAP];
		for (const { at, dir, d } of along(way.line, step, 1.5 + dash / 2))
			if (!inside(d, clear)) out.push(bar(off(at, dir, 0, side), dir, dash, NARROW));
	}
	return out;
}

function zebra({ at, dir, way }: Crossing): Paths {
	const out: Paths = [];
	const n = Math.floor((way.width - 0.7) / (2 * WIDE));
	for (let i = 0; i < n; i++)
		out.push(bar(off(at, dir, 0, (i - (n - 1) / 2) * 2 * WIDE), dir, 4, WIDE));
	return out;
}

function edges({ at, dir, way }: Crossing): Paths {
	const out: Paths = [];
	for (const s of [-DEEP / 2, DEEP / 2])
		for (let t = -way.width / 2 + 0.45; t < way.width / 2 - 0.5; t += 0.7)
			out.push(bar(off(at, dir, s, t + 0.25), right(dir), 0.5, NARROW));
	return out;
}

/** Where cars wait for the light, and the arrows that lead there. */
function stopping({ at, dir, way, d }: Crossing, clear: [number, number][]): Paths {
	const out: Paths = [];
	const long = lengthOf(way.line);
	for (const ahead of way.oneway ? [1] : [1, -1]) {
		const before = d - ahead * (DEEP / 2 + 1.25);
		if (before < 0 || before > long || inside(before, clear)) continue;
		const go: Pt = [dir[0] * ahead, dir[1] * ahead];
		const wide = way.oneway ? way.width - 0.7 : way.width / 2 - 0.35;
		const side = way.oneway ? 0 : wide / 2;
		const line = off(at, go, -(DEEP / 2 + 1.25), side);
		out.push(bar(line, right(go), wide, WIDE));
		const each = Math.min(LANE, way.width / way.lanes);
		const n = way.oneway ? way.lanes : way.lanes / 2;
		if (n < 2) continue;
		for (const back of [14, 34]) {
			const from = before - ahead * back;
			if (from < 0 || from > long || inside(from, clear)) continue;
			for (let i = 0; i < n; i++) {
				const t = way.oneway ? (i - (n - 1) / 2) * each : (i + 0.5) * each;
				const place = [...along(way.line, 1e9, from)][0]!;
				const way1: Pt = [place.dir[0] * ahead, place.dir[1] * ahead];
				out.push(...arrow(off(place.at, way1, 0, t), way1));
			}
		}
	}
	return out;
}

/** The arrow for straight on: 5 m long, as tall drivers see it squeezed. */
function arrow(at: Pt, dir: Pt): Paths {
	const tip = off(at, dir, 2.5);
	const wing = (t: number) => off(at, dir, 0.7, t);
	return [bar(off(at, dir, -0.9), dir, 3.2, 0.15), quad(tip, wing(0.32), wing(0), wing(-0.32))];
}

/** A bicycle seen from the saddle: two wheels and the frame between them. */
function bicycle(at: Pt, dir: Pt): Paths {
	const out: Paths = [];
	const side = right(dir);
	const place = (s: number, t: number) => off(at, dir, s, t);
	for (const s of [-0.42, 0.42])
		for (let k = 0; k < 10; k++) {
			const a = (k / 10) * Math.PI * 2;
			const p = place(-0.3 + 0.27 * Math.sin(a), s + 0.27 * Math.cos(a));
			const round: Pt = [
				side[0] * -Math.sin(a) + dir[0] * Math.cos(a),
				side[1] * -Math.sin(a) + dir[1] * Math.cos(a)
			];
			out.push(bar(p, round, 0.19, 0.06));
		}
	const bone = (a: [number, number], b: [number, number]) => {
		const [p, q] = [place(...a), place(...b)];
		const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
		out.push(
			bar(
				[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
				[(q[0] - p[0]) / long, (q[1] - p[1]) / long],
				long,
				0.06
			)
		);
	};
	bone([-0.3, -0.42], [0.2, -0.2]);
	bone([0.2, -0.2], [0.2, 0.28]);
	bone([0.2, 0.28], [-0.3, 0.02]);
	bone([-0.3, 0.02], [0.2, -0.2]);
	bone([-0.3, 0.42], [0.36, 0.26]);
	bone([-0.3, 0.02], [-0.3, -0.42]);
	return out;
}

export type Marks = { paint: Paths[]; symbols: Paths[] };
export function marksOf(
	ways: readonly Way[],
	crossings: readonly Crossing[],
	joints: Joints
): Marks {
	const paint: Paths[] = [];
	const symbols: Paths[] = [];
	for (const way of ways) {
		if (!inCore(way.line)) continue;
		if (drives(way) && (way.lanes > 2 || (way.lanes === 2 && way.kind !== 'residential'))) {
			const own = crossings.filter((c) => c.way === way && c.style !== 'plain');
			const clear = [
				...joints.within(way),
				...own.map((c): [number, number] => [c.d - 4.4, c.d + 4.4])
			];
			paint.push(lanes(way, clear));
		}
		if (way.paved === 'cycle') {
			// Kept only where the lane crosses a carriageway: the bake cuts the rest away.
			for (const side of [-1, 1])
				for (const { at, dir } of along(way.line, 0.9, 0.3))
					paint.push([bar(off(at, dir, 0, side * (way.width / 2 + 0.1)), dir, 0.5, NARROW)]);
			for (const { at, dir } of along(way.line, 45, 8)) symbols.push(bicycle(at, dir));
		}
	}
	for (const c of crossings) {
		if (c.style === 'plain') continue;
		paint.push(c.style === 'zebra' ? zebra(c) : edges(c));
		if (c.style === 'signals') paint.push(stopping(c, joints.within(c.way)));
	}
	return { paint: paint.filter((p) => p.length), symbols };
}
