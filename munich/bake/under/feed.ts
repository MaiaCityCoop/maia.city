// The trains of one ordinary school-day Tuesday from the official timetable files, each with the
// second at which it leaves every station: the files and the day are those of bake/lines.
import { toLocal } from '../../city/geo';
import { SOURCES } from '../lines/sources';
import { openZip } from '../lines/zip';

export type Call = { name: string; x: number; z: number; second: number };
export type Trip = { system: 'u' | 's'; line: string; calls: Call[] };

const FOLDER = new URL('../../.cache/lines', import.meta.url).pathname;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const clock = (text: string): number => {
	const [h = 0, m = 0, s = 0] = text.split(':').map(Number);
	return h * 3600 + m * 60 + s;
};

function tripsOf({ file, day, kindOf }: (typeof SOURCES)[number]): Trip[] {
	const tables = openZip(`${FOLDER}/${file}`);
	const lines = new Map<string, Omit<Trip, 'calls'>>();
	tables.each('routes.txt', (r) => {
		const line = r('route_short_name');
		const system = kindOf({ type: r('route_type'), name: line });
		if (system === 'u' || system === 's') lines.set(r('route_id'), { system, line });
	});
	if (!lines.size) return [];
	const date = day.replaceAll('-', '');
	const weekday = DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]!;
	const runs = new Set<string>();
	tables.each('calendar.txt', (c) => {
		if (c(weekday) === '1' && c('start_date') <= date && date <= c('end_date'))
			runs.add(c('service_id'));
	});
	tables.each('calendar_dates.txt', (c) => {
		if (c('date') !== date) return;
		if (c('exception_type') === '1') runs.add(c('service_id'));
		else runs.delete(c('service_id'));
	});
	const trips = new Map<string, Omit<Trip, 'calls'> & { calls: (Call & { n: number })[] }>();
	tables.each('trips.txt', (t) => {
		const line = lines.get(t('route_id'));
		if (line && runs.has(t('service_id'))) trips.set(t('trip_id'), { ...line, calls: [] });
	});
	const stops = new Map<string, { name: string; x: number; z: number }>();
	tables.each('stops.txt', (s) => {
		const [x, z] = toLocal(Number(s('stop_lon')), Number(s('stop_lat')));
		stops.set(s('stop_id'), { name: s('stop_name'), x, z });
	});
	tables.each('stop_times.txt', (t) => {
		const trip = trips.get(t('trip_id'));
		const second = clock(t('departure_time') || t('arrival_time'));
		trip?.calls.push({ ...stops.get(t('stop_id'))!, second, n: Number(t('stop_sequence')) });
	});
	for (const { calls } of trips.values()) calls.sort((a, b) => a.n - b.n);
	return [...trips.values()];
}

let all: Trip[] | undefined;
/** Every train of the U-Bahn and S-Bahn on that day; another German city's S1 is left out. */
export function railTrips(): Trip[] {
	const near = ({ x, z }: Call) => Math.hypot(x, z) < 6000;
	all ??= SOURCES.flatMap(tripsOf).filter((t) => t.calls.some(near));
	return all;
}
