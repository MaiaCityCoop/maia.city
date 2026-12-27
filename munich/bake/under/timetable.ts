// Which train leaves which station at which second: every trip of the day laid on the tracks it
// runs on. It is kept by the hour, because the city's clock can stand still while its trains run.
import { inBox, WORLD } from '../../city/geo';
import type { RailTimes, Station } from '../../engine/under/lines';
import { APART, spread } from '../../engine/rail/spread';
import { type Call, railTrips, type Trip } from './feed';
import { ROUTES, type Route } from './routes';

/** How the files shorten or misspell a name, and how it stands on the station's wall. */
const SPELT: [RegExp, string][] = [
	[/^Garch\.,Forschungsz\.$/, 'Garching-Forschungszentrum'],
	[/^Mailingerstraße$/, 'Maillingerstraße'],
	[/^München Flughafen.*/, 'Flughafen München'],
	[/^München Hbf.*/, 'Hauptbahnhof'],
	[/^München Ost$/, 'Ostbahnhof'],
	[/^München St\.Martin-Str\.$/, 'St.-Martin-Straße'],
	[/^München[ -]/, ''],
	[/ ?\((Obb|Oberbay)\)$/, '']
];
export const spelt = (name: string): string =>
	SPELT.reduce((said, [from, to]) => said.replace(from, to), name);

/** Metres between a stop in the file and the same stop on the map. */
const SAME = 90;
type Laid = {
	route: number;
	line: string;
	to: string;
	second: number;
	first: number;
	last: number;
	/** Goes on from `last` where this track does not lead. */
	parts: boolean;
};

/** The stations of a route a trip calls at in the right order, as [place on the route, call]. */
function along({ vias }: Route, calls: readonly Call[]): [number, number][] {
	const out: [number, number][] = [];
	let from = 0;
	vias.forEach(({ at }, v) => {
		for (let c = from; c < calls.length; c++) {
			if (Math.hypot(calls[c]!.x - at[0], calls[c]!.z - at[1]) > SAME) continue;
			out.push([v, c]);
			from = c + 1;
			return;
		}
	});
	return out;
}

/** A trip on the track that has the most of its stations, or null where it runs on none. */
function lay({ system, line, calls }: Trip): Laid | null {
	let best: { route: number; met: [number, number][] } | null = null;
	ROUTES.forEach((r, route) => {
		if (r.system !== system) return;
		const met = along(r, calls);
		if (met.length > (best?.met.length ?? 1)) best = { route, met };
	});
	if (!best) return null;
	const { route, met } = best as { route: number; met: [number, number][] };
	const { vias, anchor } = ROUTES[route]!;
	const there = met.find(([v]) => vias[v]!.station === anchor);
	if (!there) return null;
	const [head, tail] = [met[0]!, met.at(-1)!];
	return {
		...{ route, line, to: spelt(calls.at(-1)!.name), second: calls[there[1]]!.second },
		// Where a run begins, ends or leaves for another way, no train of it goes further.
		first: head[0],
		last: tail[0],
		parts: tail[0] < vias.length - 1 && tail[1] < calls.length - 1
	};
}

/** The same train twice in the file is one; one that divides on its way has both ends on its sign. */
function joined(list: Laid[]): Laid[] {
	const often = (to: string) => list.filter((o) => o.to === to).length;
	const out: Laid[] = [];
	for (const one of list.toSorted((a, b) => a.second - b.second || often(b.to) - often(a.to))) {
		const twin = out.findLast((o) => o.line === one.line && one.second - o.second < 30);
		if (!twin) out.push({ ...one });
		else twin.to = [...new Set([...twin.to.split(' / '), one.to])].sort().join(' / ');
	}
	return out;
}

const turn = (route: Route) => `${route.anchor} ${route.name.split('-')[1]}`;

/** Every station in the box: its name, where it is, and the lines that call there. */
function stationsOf(trips: readonly Trip[]): Station[] {
	const out: (Station & { n: number })[] = [];
	for (const { system, line, calls } of trips)
		for (const { name, x, z } of calls) {
			if (!inBox(x, z, WORLD)) continue;
			const title = spelt(name);
			// "Karlsplatz" of the S-Bahn is the "Karlsplatz (Stachus)" of the U-Bahn.
			let own = out.find(
				(s) =>
					Math.hypot(s.x / s.n - x, s.z / s.n - z) < 420 &&
					(s.title.startsWith(title) || title.startsWith(s.title))
			);
			if (!own) out.push((own = { title, x: 0, z: 0, u: [], s: [], n: 0 }));
			if (title.length > own.title.length) own.title = title;
			own.x += x;
			own.z += z;
			own.n++;
			if (!own[system].includes(line)) own[system].push(line);
		}
	return out
		.map(({ title, x, z, u, s, n }) => ({
			...{ title, x: Math.round(x / n), z: Math.round(z / n), u: u.sort(), s: s.sort() }
		}))
		.sort((a, b) => a.title.localeCompare(b.title, 'de'));
}

/** The plan of every line that runs in the tunnels: its longest run, and where one can change. */
function plansOf(trips: readonly Trip[], lines: readonly string[]): RailTimes['plans'] {
	const bare = (name: string) => spelt(name).replace(/ \(.*\)$/, '');
	const at = new Map<string, Set<string>>();
	for (const { line, calls } of trips)
		for (const { name } of calls) at.set(bare(name), (at.get(bare(name)) ?? new Set()).add(line));
	return lines.map((line) => {
		const own = trips.filter((t) => t.line === line);
		const { calls } = own.reduce((a, b) => (b.calls.length > a.calls.length ? b : a));
		const stops = calls.map(({ name }) => ({
			name: bare(name),
			change: [...at.get(bare(name))!].filter((l) => l !== line).sort()
		}));
		return { line, stops };
	});
}

export function bakeTimes(): { times: RailTimes; calls: Uint16Array } {
	const trips = railTrips();
	const laid = trips.map(lay).filter((l): l is Laid => !!l);
	const goals: RailTimes['goals'] = [];
	const goalOf = ({ line, to }: Laid): number => {
		const known = goals.findIndex((g) => g.line === line && g.to === to);
		return known >= 0 ? known : goals.push({ line, to }) - 1;
	};
	const rows: number[][] = [];
	for (const way of new Set(ROUTES.map(turn)))
		for (let hour = 0; hour < 24; hour++) {
			const mine = laid.filter(
				(l) => turn(ROUTES[l.route]!) === way && Math.floor(l.second / 3600) % 24 === hour
			);
			const list = ROUTES.flatMap((_, r) => joined(mine.filter((l) => l.route === r)));
			list.sort((a, b) => a.second - b.second);
			const system = ROUTES[list[0]?.route ?? 0]!.system;
			const seconds = spread(
				list.map((l) => l.second % 3600),
				APART[system]
			);
			list.forEach((l, i) => {
				const at = Math.round((((seconds[i]! % 3600) + 3600) % 3600) * 10);
				rows.push([l.route * 24 + hour, at, goalOf(l), +l.parts * 256 + l.first * 16 + l.last]);
			});
		}
	rows.sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
	const anchors = ROUTES.map((r) => r.anchor);
	const lines = ROUTES.map((_, r) => [
		...new Set(laid.filter((l) => l.route === r).map((l) => l.line))
	]);
	const plans = plansOf(trips, [...new Set(lines.flat())].sort());
	const stations = stationsOf(trips);
	return {
		times: { goals, anchors, lines: lines.map((l) => l.sort()), stations, plans },
		calls: new Uint16Array(rows.flat())
	};
}
