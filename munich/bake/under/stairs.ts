// The mapped stairs of a station as flights in space: which floors they join is read from the ways
// that meet at their ends.
import type { Pt } from '../../city/geo';
import { within } from '../../city/outlines';
import type { At, Flight } from '../../engine/under/plan';
import { linesOfRow, rows } from '../source';
import type { Levels } from './levels';

type Way = { id: string; steps: boolean; open: boolean; line: Pt[]; level: number | null };
const key = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;

let all: Way[] | undefined;
function ways(): Way[] {
	all ??= rows('segment')
		.filter((r) => /^(steps|footway|pedestrian|path|living_street|service)$/.test(r.class ?? ''))
		.flatMap((r) => {
			const rule = (r.level_rules as { value: number }[] | null)?.[0];
			return linesOfRow(r.geometry).map((line) => ({
				id: r.id.slice(0, 6),
				steps: r.class === 'steps',
				/** Squares and streets are under the open sky, whatever the map leaves out. */
				open: !/steps|footway/.test(r.class ?? ''),
				line,
				level: rule?.value ?? null
			}));
		});
	return all;
}

const inside = ([x, z]: Pt, [a, b, c, d]: Levels['box']) => x > a && x < c && z > b && z < d;

/** A mapped level at a place, after the corrections. */
function real(level: number, p: Pt, { fix = [] }: Levels): number {
	for (const f of fix) if (f.of === level && inside(p, f.box)) return f.is;
	return level;
}

/** The ways on one floor under a station. */
export function floorWays(levels: Levels, level: number): Pt[][] {
	return ways()
		.filter((w) => !w.steps && w.line.some((p) => inside(p, levels.box)))
		.filter(({ line, level: own }) => {
			const middle = line[line.length >> 1]!;
			return real(own ?? 0, middle, levels) === level && (own !== null || level !== 0);
		})
		.map((w) => w.line);
}

/** Tangent of the steepest an escalator or a stair may be: 30 degrees. */
const STEEP = Math.tan(Math.PI / 6);

export type Raw = { a: Pt; b: Pt; from: number; to: number };
/** The mapped platforms: what a flight inside one stands on, where the map names no level. */
export type Stood = { level: number; ring: Pt[] };

/** What the ways meeting at a flight's end say: a level, the street, nothing certain, or no way. */
type Met = { level: number | null; street: boolean; any: boolean };

function meetings(levels: Levels): Map<string, Met> {
	const out = new Map<string, Met>();
	for (const w of ways()) {
		if (w.steps) continue;
		for (const p of w.line) {
			const met = out.get(key(p)) ?? { level: null, street: false, any: false };
			const level = real(w.level ?? 0, p, levels);
			if (level < 0) met.level = Math.min(met.level ?? 0, level);
			met.street ||= w.open;
			met.any = true;
			out.set(key(p), met);
		}
	}
	return out;
}

/** The level of an end that no levelled way meets, from the flight's own level and its other end. */
function guess(end: Pt, met: Met | undefined, own: number | null, other: number, floors: Stood[]) {
	if (met?.street) return 0;
	if (own !== null && own !== other) return own;
	const on = floors.filter((f) => f.level < other && within(f.ring, ...end)).map((f) => f.level);
	const under = on.length ? Math.max(...on) : 0;
	// A platform lies under many a stair to the street; only the next floor down can be its foot.
	if (own !== null && met && under !== other - 1) return other + 1;
	return under;
}

/** Every mapped flight of a station with the two floors it joins. */
export function mappedFlights(levels: Levels, floors: Stood[]): Raw[] {
	const meets = meetings(levels);
	const out: Raw[] = [];
	for (const w of ways()) {
		if (!w.steps || levels.skip?.includes(w.id) || !w.line.some((p) => inside(p, levels.box)))
			continue;
		const [a, b] = [w.line[0]!, w.line.at(-1)!];
		const known = levels.known?.[w.id];
		if (known) {
			const [from, to, low] = known;
			out.push(low === 'first' ? { a, b, from, to } : { a: b, b: a, from, to });
			continue;
		}
		const [ma, mb] = [meets.get(key(a)), meets.get(key(b))];
		let [from, to] = [ma?.level ?? null, mb?.level ?? null];
		if (from === null && to === null) continue;
		from ??= guess(a, ma, w.level, to!, floors);
		to ??= guess(b, mb, w.level, from, floors);
		if (from === to) continue;
		out.push(from < to ? { a, b, from, to } : { a: b, b: a, from: to, to: from });
	}
	return out;
}

/** Flights side by side share a direction, both floors and a landing. */
function groups(list: Raw[]): Raw[][] {
	const out: Raw[][] = [];
	for (const f of list) {
		const same = out.find((g) =>
			g.some((o) => {
				const [ux, uz] = [f.b[0] - f.a[0], f.b[1] - f.a[1]];
				const [vx, vz] = [o.b[0] - o.a[0], o.b[1] - o.a[1]];
				const along = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz));
				const apart = Math.hypot(f.a[0] - o.a[0], f.a[1] - o.a[1]);
				return along > 0.97 && apart < 4 && f.from === o.from && f.to === o.to;
			})
		);
		if (same) same.push(f);
		else out.push([f]);
	}
	return out;
}

/** `y` gives the height of a level, `street` that of the pavement. */
export function flightsOf(
	list: Raw[],
	y: (level: number) => number,
	street: (p: Pt) => number
): Flight[] {
	const out: Flight[] = [];
	for (const [number, group] of groups(list).entries()) {
		const [{ a, b, from, to }] = group as [Raw];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		// Right of the way up; with traffic on the right, the outermost one there goes up.
		const right: Pt = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
		const side = (f: Raw) => f.a[0] * right[0] + f.a[1] * right[1];
		group.sort((p, q) => side(p) - side(q));
		const [low, high] = [y(from), to === 0 ? street(b) : y(to)];
		const rise = high - low;
		group.forEach((f, i) => {
			const far = Math.max(1, rise / STEEP / Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]));
			const end: Pt = [f.a[0] + (f.b[0] - f.a[0]) * far, f.a[1] + (f.b[1] - f.a[1]) * far];
			const last = i === group.length - 1;
			const moves = group.length > 1 && (rise > 12 || i === 0 || last);
			const kind = !moves ? 'stairs' : last && (group.length > 1 || i) ? 'up' : 'down';
			out.push({
				low: [f.a[0], low, f.a[1]] as At,
				high: [end[0], high, end[1]] as At,
				wide: kind === 'stairs' ? 1.8 : 1,
				kind: group.length === 2 && kind === 'down' && rise < 7 ? 'stairs' : kind,
				from,
				to,
				group: number
			});
		});
	}
	return out;
}
