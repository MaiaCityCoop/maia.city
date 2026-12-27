// One timetable file on one day: every line that touches the city, as the stops it calls at in
// turn, the way it takes and the minute of every departure.
import { toLocal, WORLD, type Pt } from '../../city/geo';
import type { Kind } from '../../engine/lines';
import { openZip, type Tables } from './zip';

export type Call = { name: string; x: number; z: number; inside: boolean };
export type Pattern = {
	kind: Kind;
	line: string;
	/** 0 or 1 as the file has it: there and back. */
	direction: string;
	sign: string;
	calls: Call[];
	path: Pt[];
	/** Minutes of the day at which it leaves its first stop inside the box. */
	starts: number[];
	/** Seconds from that stop to every other one, in the commonest run. */
	after: number[];
};
export type Source = {
	file: string;
	/** An ordinary school-day Tuesday on which the file is valid. */
	day: string;
	kindOf: (route: { type: string; name: string }) => Kind | undefined;
};

/** Ways are kept this far beyond the box, so that nothing starts in the picture. */
const BEYOND = 500;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const within = ([x, z]: Pt, more = 0) =>
	x >= WORLD.minX - more &&
	x <= WORLD.maxX + more &&
	z >= WORLD.minZ - more &&
	z <= WORLD.maxZ + more;

/** Leaves out points that lie within `far` metres of the straight line between their neighbours. */
export function simple(line: Pt[], far = 0.8): Pt[] {
	if (line.length < 3) return line;
	const [a, b] = [line[0]!, line.at(-1)!];
	const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
	const long = Math.hypot(dx, dz);
	let [most, k] = [0, 0];
	for (let i = 1; i < line.length - 1; i++) {
		const [x, z] = [line[i]![0] - a[0], line[i]![1] - a[1]];
		const d = long > 1e-6 ? Math.abs(dx * z - dz * x) / long : Math.hypot(x, z);
		if (d > most) [most, k] = [d, i];
	}
	if (most <= far) return [a, b];
	return [...simple(line.slice(0, k + 1), far).slice(0, -1), ...simple(line.slice(k), far)];
}

/**
 * Takes out spurs: places where the drawn way runs a few metres aside and straight back, as it does
 * at some stops in the operator's file. No bus drives so; it would halt there and turn on the spot.
 */
export function withoutSpurs(line: Pt[], long = 40): Pt[] {
	const out: Pt[] = [];
	const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
	for (const p of line) {
		const [a, b] = [out.at(-2), out.at(-1)];
		if (a && b && far(a, p) < 1.5 && far(a, b) > 3 && far(a, b) < long) out.pop();
		else out.push(p);
	}
	return out;
}

const seconds = (clock: string) => {
	const [h, m, s] = clock.split(':').map(Number) as [number, number, number];
	return h * 3600 + m * 60 + s;
};

function running(tables: Tables, day: string): Set<string> {
	const date = day.replaceAll('-', '');
	const weekday = DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]!;
	const on = new Set<string>();
	tables.each('calendar.txt', (c) => {
		if (c('start_date') <= date && date <= c('end_date') && c(weekday) === '1')
			on.add(c('service_id'));
	});
	tables.each('calendar_dates.txt', (c) => {
		if (c('date') !== date) return;
		if (c('exception_type') === '1') on.add(c('service_id'));
		else on.delete(c('service_id'));
	});
	return on;
}

type Trip = { kind: Kind; line: string; direction: string; sign: string; shape: string };
type Halted = { order: number; stop: string; time: number }[];

function trips(tables: Tables, source: Source): Map<string, Trip> {
	const on = running(tables, source.day);
	const routes = new Map<string, { kind: Kind; line: string }>();
	tables.each('routes.txt', (r) => {
		const line = r('route_short_name');
		const kind = source.kindOf({ type: r('route_type'), name: line });
		if (kind) routes.set(r('route_id'), { kind, line });
	});
	const out = new Map<string, Trip>();
	tables.each('trips.txt', (t) => {
		const route = routes.get(t('route_id'));
		if (!route || !on.has(t('service_id'))) return;
		const [direction, sign, shape] = [t('direction_id'), t('trip_headsign'), t('shape_id')];
		out.set(t('trip_id'), { ...route, direction, sign, shape });
	});
	return out;
}

function shapes(tables: Tables, wanted: Set<string>): Map<string, Pt[]> {
	const points = new Map<string, { order: number; at: Pt }[]>();
	if (tables.has('shapes.txt') && wanted.size)
		tables.each('shapes.txt', (p) => {
			const id = p('shape_id');
			if (!wanted.has(id)) return;
			const at = toLocal(Number(p('shape_pt_lon')), Number(p('shape_pt_lat')));
			const list = points.get(id) ?? [];
			points.set(id, list);
			list.push({ order: Number(p('shape_pt_sequence')), at });
		});
	return new Map(
		[...points].map(([id, list]) => {
			const all = list.sort((a, b) => a.order - b.order).map((p) => p.at);
			// In one piece from its first to its last point near the box.
			const first = all.findIndex((p) => within(p, BEYOND));
			const last = all.findLastIndex((p) => within(p, BEYOND));
			return [id, first < 0 ? [] : withoutSpurs(simple(all.slice(first, last + 1)))];
		})
	);
}

/** Runs that call at stops of the same names in the same order are one pattern. */
export function readFeed(folder: string, source: Source): Pattern[] {
	const tables = openZip(`${folder}/${source.file}`);
	const all = trips(tables, source);
	const stops = new Map<string, Call>();
	tables.each('stops.txt', (s) => {
		const at = toLocal(Number(s('stop_lon')), Number(s('stop_lat')));
		// The regional file puts the town before every name.
		const name = s('stop_name').replace(/^München, /, '');
		stops.set(s('stop_id'), { name, x: at[0], z: at[1], inside: within(at) });
	});
	const halted = new Map<string, Halted>();
	tables.each('stop_times.txt', (t) => {
		const id = t('trip_id');
		const trip = all.get(id);
		if (!trip) return;
		const time = seconds(t('departure_time') || t('arrival_time'));
		const list = halted.get(id) ?? [];
		halted.set(id, list);
		list.push({ order: Number(t('stop_sequence')), stop: t('stop_id'), time });
		trip.sign ||= t('stop_headsign');
	});
	const groups = new Map<string, { trip: Trip; halts: Halted }[]>();
	for (const [id, halts] of halted) {
		if (!halts.some((h) => stops.get(h.stop)!.inside)) continue;
		halts.sort((a, b) => a.order - b.order);
		const trip = all.get(id)!;
		const names = halts.map((h) => stops.get(h.stop)!.name);
		const key = [trip.kind, trip.line, trip.direction, ...names].join('|');
		groups.set(key, [...(groups.get(key) ?? []), { trip, halts }]);
	}
	const paths = shapes(
		tables,
		new Set([...groups.values()].flatMap((g) => g.map((r) => r.trip.shape)).filter(Boolean))
	);
	return [...groups.values()].map((runs) => patternOf(once(runs), stops, paths));
}

/** The operator's file has trains of the U7 twice: two cannot leave one platform at one second. */
function once<R extends { trip: Trip; halts: Halted }>(runs: R[]): R[] {
	const seen = new Set<string>();
	return runs.filter(({ trip, halts }) => {
		const key = `${halts[0]!.time}|${halts[0]!.stop}`;
		if (trip.kind !== 'u' || !seen.has(key)) return seen.add(key);
		return false;
	});
}

function patternOf(
	runs: { trip: Trip; halts: Halted }[],
	stops: Map<string, Call>,
	paths: Map<string, Pt[]>
): Pattern {
	// At some stops the runs use different platforms: the commonest choice stands for all of them.
	const variants = new Map<string, typeof runs>();
	for (const r of runs) {
		const key = `${r.trip.shape}|${r.halts.map((h) => h.stop).join('|')}`;
		variants.set(key, [...(variants.get(key) ?? []), r]);
	}
	const common = [...variants.values()].reduce((a, b) => (b.length > a.length ? b : a));
	const { trip, halts } = common[common.length >> 1]!;
	const calls = halts.map((h) => stops.get(h.stop)!);
	const first = calls.findIndex((c) => c.inside);
	return {
		kind: trip.kind,
		line: trip.line,
		direction: trip.direction,
		sign: trip.sign || calls.at(-1)!.name,
		calls,
		path: paths.get(trip.shape) ?? [],
		starts: runs.map((r) => Math.floor(r.halts[first]!.time / 60) % 1440).sort((a, b) => a - b),
		after: halts.map((h) => h.time - halts[first]!.time)
	};
}
