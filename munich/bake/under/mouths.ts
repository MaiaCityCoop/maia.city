// The ways in from the street to the stations that are not built as rooms: every mapped flight of
// stairs whose lower end meets a passage under the ground and whose upper end does not. Flights
// side by side share one opening. Nothing is invented: where the map draws no stairs there is none.
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { inBox, WORLD } from '../../city/geo';
import type { Mouth, Plan } from '../../engine/under/plan';
import type { Station } from '../../engine/under/lines';
import { linesOfRow, polygonsOf, rows } from '../source';

type Way = { steps: boolean; below: boolean; inside: boolean; line: Pt[] };
const key = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const apart = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function walks(): Way[] {
	type Rule = { values?: string[]; value?: number };
	return rows('segment')
		.filter((r) =>
			/^(steps|footway|pedestrian|path|living_street|service|residential|cycleway)$/.test(
				r.class ?? ''
			)
		)
		.flatMap((r) => {
			const flags = ((r.road_flags as Rule[] | null) ?? []).flatMap((f) => f.values ?? []);
			const level = (r.level_rules as Rule[] | null)?.[0]?.value ?? 0;
			const below = flags.includes('is_tunnel') || level < 0;
			const inside = flags.includes('is_indoor');
			const steps = r.class === 'steps';
			return linesOfRow(r.geometry).map((line) => ({ steps, below, inside, line }));
		});
}

/** One flight from the pavement down. */
type Flight = { top: Pt; foot: Pt; station: number };

/** Metres a flight may be long on the plan, and from a passage's end to the platform it serves. */
const [SHORT, LONG, REACH] = [5.5, 19, 14];
/** Metres between two flights that share an opening, and the width of a single one. */
const [BESIDE, WIDE] = [3.6, 1.7];

/** The middle of every mapped platform under the ground, as points a few metres apart. */
function platforms(): Pt[] {
	return rows('infrastructure')
		.filter((r) => r.class === 'platform')
		.filter((r) => Number((r.source_tags as Record<string, string> | null)?.level ?? 0) < 0)
		.flatMap((r) => polygonsOf(r.geometry).flatMap(([ring]) => ring!));
}

type Net = Map<string, Way[]>;

/**
 * Every corner of the passages from which one gets to a platform without coming up again. An
 * underpass below a street looks like a way in, but leads to no train.
 */
function served(all: readonly Way[], meets: Net): Set<string> {
	const edges = platforms();
	const hidden = (w: Way) => w.below || w.inside;
	const seen = new Set<string>();
	const next = all
		.filter(hidden)
		.flatMap((w) => w.line)
		.filter((p) => edges.some((e) => apart(e, p) < REACH));
	for (let p = next.pop(); p; p = next.pop()) {
		if (seen.has(key(p))) continue;
		seen.add(key(p));
		for (const way of meets.get(key(p))!) if (hidden(way)) next.push(...way.line);
	}
	return seen;
}

function flights(stations: readonly Station[]): Flight[] {
	const all = walks();
	const meets: Net = new Map();
	for (const way of all)
		for (const p of way.line) meets.set(key(p), [...(meets.get(key(p)) ?? []), way]);
	const trains = served(all, meets);
	const out: Flight[] = [];
	for (const way of all) {
		if (!way.steps) continue;
		const [a, b] = [way.line[0]!, way.line.at(-1)!];
		const long = apart(a, b);
		if (long < SHORT || long > LONG || !inBox(...a, WORLD)) continue;
		// What the ways at an end say: under the ground, or a pavement in the open.
		const [deepA, deepB] = [a, b].map((p) => meets.get(key(p))!.some((w) => w !== way && w.below));
		const [openA, openB] = [a, b].map((p) =>
			meets.get(key(p))!.some((w) => w !== way && !w.below && !w.steps)
		);
		const down = deepB && !deepA && openA ? 1 : deepA && !deepB && openB ? -1 : 0;
		if (!down) continue;
		const [top, foot] = down > 0 ? [a, b] : [b, a];
		if (!trains.has(key(foot))) continue;
		const far = stations.map((s) => apart([s.x, s.z], top));
		out.push({ top, foot, station: far.indexOf(Math.min(...far)) });
	}
	return out;
}

/** Flights side by side that lead down the same way, as one opening. */
function together(list: readonly Flight[]): Flight[][] {
	const groups: Flight[][] = [];
	for (const f of list) {
		const own = groups.find((g) =>
			g.some((o) => apart(o.top, f.top) < BESIDE && apart(o.foot, f.foot) < BESIDE)
		);
		if (own) own.push(f);
		else groups.push([f]);
	}
	return groups;
}

export function bakeMouths(
	stations: readonly Station[],
	plans: readonly Plan[],
	ground: HeightAt,
	indoors: (p: Pt) => boolean
): Mouth[] {
	const built = plans.map(({ centre }) => centre);
	// The five stations have their own ways in, stair by stair down to the platforms.
	const known = (p: Pt) =>
		plans.some((plan) => plan.entrances.some((e) => apart(e.top, p) < 12)) ||
		built.some((c) => apart(c, p) < 60);
	const list = flights(stations).filter((f) => !known(f.top));
	return together(list).flatMap((group): Mouth[] => {
		const n = group.length;
		const mean = (get: (f: Flight) => number) => group.reduce((s, f) => s + get(f), 0) / n;
		const top: Pt = [mean((f) => f.top[0]), mean((f) => f.top[1])];
		const foot: Pt = [mean((f) => f.foot[0]), mean((f) => f.foot[1])];
		const run = apart(top, foot);
		const down: Pt = [(foot[0] - top[0]) / run, (foot[1] - top[1]) / run];
		const aside = group.map((f) => (f.top[0] - top[0]) * -down[1] + (f.top[1] - top[1]) * down[0]);
		const wide = Math.max(...aside) - Math.min(...aside) + WIDE;
		if (indoors([(top[0] + foot[0]) / 2, (top[1] + foot[1]) / 2])) return [];
		const station = group[0]!.station;
		return [{ station, top, down, run, wide: Math.max(wide, 2.2), y: ground(...top) }];
	});
}
