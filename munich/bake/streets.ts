// Streets, tracks and paths of the map as widened areas, one list per surface, and as centre lines
// for the traffic. Whatever runs in a tunnel is left out.
import type { Pt } from '../city/geo';
import type { Surface } from '../city/layers';
import { widen, type Paths } from './clip';
import { linesOfRow, rows, type Row } from './source';

type Flag = { values: string[] | null; between: [number, number] | null };
type Level = { value: number; between: [number, number] | null };
type Way = { surface: Surface; width: number };
export type Street = { line: Pt[]; kind: string; width: number; oneway: boolean; name: string };

const ROADS: Record<string, Way> = {
	motorway: { surface: 'asphalt', width: 14 },
	trunk: { surface: 'asphalt', width: 13 },
	primary: { surface: 'asphalt', width: 12 },
	secondary: { surface: 'asphalt', width: 10 },
	tertiary: { surface: 'asphalt', width: 8 },
	residential: { surface: 'asphalt', width: 6.5 },
	unclassified: { surface: 'asphalt', width: 6.5 },
	living_street: { surface: 'plaza', width: 6 },
	service: { surface: 'asphalt', width: 4 },
	pedestrian: { surface: 'plaza', width: 7 },
	cycleway: { surface: 'cycle', width: 2.2 },
	footway: { surface: 'path', width: 2.4 },
	path: { surface: 'path', width: 2.2 },
	track: { surface: 'path', width: 3 },
	steps: { surface: 'plaza', width: 2.6 }
};

const lengths = (line: Pt[]) => {
	const at = [0];
	for (let i = 1; i < line.length; i++)
		at.push(at[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
	return at;
};

/** The part of a line between two fractions of its length. */
export function slice(line: Pt[], from: number, to: number): Pt[] {
	const at = lengths(line);
	const total = at.at(-1)!;
	const point = (d: number): Pt => {
		let i = 1;
		while (i < at.length - 1 && at[i]! < d) i++;
		const t = (d - at[i - 1]!) / (at[i]! - at[i - 1]! || 1);
		const a = line[i - 1]!;
		const b = line[i]!;
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	};
	const lo = from * total;
	const hi = to * total;
	return [point(lo), ...line.filter((_, i) => at[i]! > lo && at[i]! < hi), point(hi)];
}

/** The stretches of a segment that run in the open: not in a tunnel, not below ground. */
export function openParts(row: Row): [number, number][] {
	const hidden: [number, number][] = [];
	const flags = [
		...((row.road_flags as Flag[] | null) ?? []),
		...((row.rail_flags as Flag[] | null) ?? [])
	];
	for (const f of flags)
		if (f.values?.some((v) => v === 'is_tunnel' || v === 'is_indoor'))
			hidden.push(f.between ?? [0, 1]);
	for (const l of (row.level_rules as Level[] | null) ?? [])
		if (l.value < 0) hidden.push(l.between ?? [0, 1]);
	let open: [number, number][] = [[0, 1]];
	for (const [a, b] of hidden)
		open = open.flatMap(([lo, hi]): [number, number][] =>
			b <= lo || a >= hi
				? [[lo, hi]]
				: [[lo, a] as [number, number], [b, hi] as [number, number]].filter(
						([p, q]) => q - p > 1e-3
					)
		);
	return open;
}

type Rule = { access_type: string; when: { heading: string | null } | null };
const isOneway = (row: Row) =>
	((row.access_restrictions as Rule[] | null) ?? []).some(
		(r) => r.access_type === 'denied' && r.when?.heading === 'backward'
	);

function wayOf(row: Row): Way | null {
	if (row.subtype === 'rail') {
		if (row.class === 'tram') return { surface: 'tram', width: 2.5 };
		if (row.class === 'standard_gauge' || row.class === 'light_rail')
			return { surface: 'rail', width: 3.4 };
		return null;
	}
	if (row.subtype !== 'road') return null;
	const way = ROADS[String(row.class)];
	if (!way) return null;
	const mapped = (row.width_rules as { value: number }[] | null)?.[0]?.value;
	// A one-way carriageway of a big street has two or three lanes; a side street has one.
	const oneway = isOneway(row) && way.width > 9 ? way.width - 1.5 : way.width;
	return { surface: way.surface, width: mapped && mapped > 1 && mapped < 30 ? mapped : oneway };
}

export function bakeStreets(): { areas: Map<Surface, Paths[]>; streets: Street[] } {
	const areas = new Map<Surface, Paths[]>();
	const streets: Street[] = [];
	for (const row of rows('segment')) {
		const way = wayOf(row);
		if (!way) continue;
		for (const line of linesOfRow(row.geometry))
			for (const [from, to] of openParts(row)) {
				const part = from === 0 && to === 1 ? line : slice(line, from, to);
				const list = areas.get(way.surface) ?? [];
				list.push(widen(part, way.width, 0.12, way.surface !== 'tram'));
				areas.set(way.surface, list);
				streets.push({
					line: part,
					kind: row.subtype === 'rail' ? `rail-${row.class}` : String(row.class),
					width: way.width,
					oneway: isOneway(row),
					name: row.names?.primary ?? ''
				});
			}
	}
	return { areas, streets };
}
