// Streets, tracks and paths of the map: where they run, how wide they are and what they are paved
// with. The ground is cut from them and the traffic drives on their middle lines. Whatever runs in
// a tunnel is left out.
import { CORE, inBox, type Pt } from '../city/geo';
import type { Kind } from '../engine/ground/kinds';
import { rounded } from '../engine/ground/plan/rails';
import { lengthOf } from '../engine/ground/plan/shapes';
import { footprints, Fronts, roomAlong } from '../engine/ground/plan/walls';
import { lanesOf, widthOf } from '../engine/ground/plan/widths';
import { linesOfRow, polygonsOf, rows, type Row } from './source';

type Flag = { values: string[] | null; between: [number, number] | null };
type Level = { value: number; between: [number, number] | null };
export type Street = { line: Pt[]; kind: string; width: number; oneway: boolean; name: string };
/** A street as the ground needs it. */
export type Way = Street & {
	paved: Kind;
	lanes: number;
	/** Paved this wide: a street for walking reaches from house to house. */
	spread: number;
	link: boolean;
	/** Where it meets other ways: the map's own number of the joint and metres from the start. */
	joints: { id: string; d: number }[];
};
export type Plan = { ways: Way[]; fronts: Fronts };

/** The metres each class is wide when nothing better is known. */
const USUAL: Record<string, number> = {
	motorway: 14,
	trunk: 13,
	primary: 12,
	secondary: 10,
	tertiary: 8,
	residential: 6.5,
	unclassified: 6.5,
	living_street: 6,
	service: 3.6,
	pedestrian: 7,
	cycleway: 2.2,
	footway: 2.4,
	path: 2.4,
	track: 3,
	steps: 2.6
};
const DRIVEN = [
	'motorway',
	'trunk',
	'primary',
	'secondary',
	'tertiary',
	'residential',
	'unclassified'
];
export const TRAM_BED = 2.6;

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

/** The same without the ring road's viaduct at Candidplatz, the one trunk road two storeys up in
 * the city: engine/giesing builds it, and on the ground below it run other streets. */
function grounded(row: Row): [number, number][] {
	const up = ((row.level_rules as Level[] | null) ?? []).filter((l) => l.value >= 2);
	if (row.class !== 'trunk' || !up.length) return openParts(row);
	const [from, to] = up[0]!.between ?? [0, 1];
	return openParts(row).flatMap(([a, b]): [number, number][] =>
		b <= from || a >= to
			? [[a, b]]
			: (
					[
						[a, from],
						[to, b]
					] as [number, number][]
				).filter(([p, q]) => q - p > 0.03)
	);
}

type Rule = { access_type: string; when: { heading: string | null } | null };
const isOneway = (row: Row) =>
	((row.access_restrictions as Rule[] | null) ?? []).some(
		(r) => r.access_type === 'denied' && r.when?.heading === 'backward'
	);
const surfaceOf = (row: Row) => (row.road_surface as { value: string }[] | null)?.[0]?.value;

const GREEN = [
	...['park', 'garden', 'grass', 'meadow', 'recreation_ground', 'cemetery', 'forest'],
	...['grave_yard', 'allotments', 'plant_nursery']
];
/** Whether a place lies in a park or on grass. */
function greenery(): (at: Pt) => boolean {
	const rings = rows('land_use')
		.filter((r) => GREEN.includes(String(r.class)))
		.flatMap((r) => polygonsOf(r.geometry).map((p) => p[0]!))
		.map((ring) => ({
			ring,
			minX: Math.min(...ring.map((p) => p[0])),
			maxX: Math.max(...ring.map((p) => p[0]))
		}));
	return ([x, z]) =>
		rings.some(({ ring, minX, maxX }) => {
			if (x < minX || x > maxX) return false;
			let hit = false;
			for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
				const [ax, az] = ring[i]!;
				const [bx, bz] = ring[j]!;
				if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
			}
			return hit;
		});
}

const LOOSE = ['gravel', 'unpaved', 'dirt'];
/** What a way is paved with, or null when it is just a line on the pavement. */
function pavingOf(row: Row, line: Pt[], green: (at: Pt) => boolean): Kind | null {
	const kind = String(row.class);
	const surface = surfaceOf(row);
	if (row.subtype === 'rail') {
		if (kind === 'tram') return 'trambed';
		return kind === 'standard_gauge' || kind === 'light_rail' ? 'rail' : null;
	}
	if (row.subtype !== 'road') return null;
	if (DRIVEN.includes(kind))
		return surface === 'paving_stones' && kind === 'residential' ? 'lane' : 'road';
	if (kind === 'living_street') return 'plates';
	if (kind === 'pedestrian') return LOOSE.includes(surface ?? '') ? 'gravel' : 'slabs';
	if (kind === 'cycleway') return 'cycle';
	if (kind === 'service') return LOOSE.includes(surface ?? '') ? 'gravel' : 'yard';
	if (kind === 'track') return 'gravel';
	if (kind === 'steps') return 'plates';
	if (kind !== 'footway' && kind !== 'path') return null;
	const inGreen = green(slice(line, 0, 0.5).at(-1)!);
	if (LOOSE.includes(surface ?? '') || (!surface && inGreen)) return 'gravel';
	return inGreen && surface === 'paved' ? 'trail' : 'walk';
}

function wayOf(row: Row, line: Pt[], paved: Kind, fronts: Fronts): Omit<Way, 'line' | 'joints'> {
	const kind = row.subtype === 'rail' ? `rail-${row.class}` : String(row.class);
	const base = {
		kind,
		oneway: isOneway(row),
		link: row.subclass === 'link',
		name: row.names?.primary ?? '',
		paved
	};
	if (row.subtype === 'rail') {
		const width = paved === 'rail' ? 3.4 : TRAM_BED;
		return { ...base, width, spread: width, lanes: 1 };
	}
	const told = (row.width_rules as { value: number }[] | null)?.[0]?.value;
	const mapped = told && told > 1 && told < 30 ? told : null;
	const usual = USUAL[kind]!;
	const wheels = DRIVEN.includes(kind) || kind === 'service';
	const strolls = kind === 'pedestrian' && paved === 'slabs';
	const room = wheels || strolls ? roomAlong(line, fronts) : null;
	const width =
		Math.round((wheels ? widthOf({ ...base, mapped, usual }, room!) : (mapped ?? usual)) * 10) / 10;
	const gap = strolls && Number.isFinite(room!.gap) ? Math.min(room!.gap * 1.15, 26) : 0;
	return { ...base, width, spread: Math.max(width, gap), lanes: lanesOf(base) };
}

type Joint = { connector_id: string; at: number };
export function bakeStreets(): { areas: Plan; streets: Street[] } {
	const ways: Way[] = [];
	const green = greenery();
	const fronts = new Fronts(footprints());
	for (const row of rows('segment'))
		for (const line of linesOfRow(row.geometry)) {
			const paved = pavingOf(row, line, green);
			if (!paved) continue;
			const total = lengthOf(line);
			for (const [from, to] of grounded(row)) {
				const part = from === 0 && to === 1 ? line : slice(line, from, to);
				const joints = ((row.connectors as Joint[] | null) ?? [])
					.filter((j) => j.at >= from && j.at <= to)
					.map((j) => ({ id: j.connector_id, d: (j.at - from) * total }));
				ways.push({ line: part, joints, ...wayOf(row, part, paved, fronts) });
			}
		}
	const trams = ways.filter((w) => w.paved === 'trambed' && inCore(w.line));
	rounded(trams.map((w) => w.line)).forEach((line, i) => {
		trams[i]!.line = line;
	});
	const streets = ways.map(({ line, kind, width, oneway, name }) => ({
		line,
		kind,
		width,
		oneway,
		name
	}));
	return { areas: { ways, fronts }, streets };
}

export const inCore = (line: readonly Pt[], margin = 20): boolean =>
	line.some(([x, z]) =>
		inBox(x, z, {
			minX: CORE.minX - margin,
			minZ: CORE.minZ - margin,
			maxX: CORE.maxX + margin,
			maxZ: CORE.maxZ + margin
		})
	);
