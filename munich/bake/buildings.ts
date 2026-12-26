// Every building of the map as walls and a roof. Heights come from the best source there is:
// a surveyed height, else the mapped floors, else the neighbours; a machine-estimated height counts
// only when no floors are mapped, because the two often contradict each other.
import { CORE, inBox, WORLD, type Pt } from '../city/geo';
import type { HeightAt } from '../city/height';
import type { Arrays } from '../city/pack';
import { area, boundsOf, toPath, type Path, type Paths } from './clip';
import { flatRoof, linesOf, pitchedRoof, type Roof } from './roof';
import { hash, polygonsOf, rows, type Row } from './source';
import { Neighbours } from './neighbours';
import { roofColour, wallColour } from './colours';

type Source = { property: string; dataset: string };
export type Shell = {
	id: string;
	row: Row;
	rings: Paths;
	centre: Pt;
	size: number;
	core: boolean;
	part: boolean;
	bottom: number;
	top: number;
	guessed: boolean;
};

const FLOOR = 3.35;
const GROUND_FLOOR = 4.3;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** The mapped height, unless it is only an estimate and the floors are known. */
export function heightOf(row: Row): number | null {
	const floors = num(row.num_floors);
	const height = num(row.height);
	const estimated = ((row.sources as Source[] | null) ?? []).some(
		(s) => s.property === '/properties/height' && s.dataset !== 'OpenStreetMap'
	);
	if (height && !(estimated && floors)) return height;
	return floors ? GROUND_FLOOR + (floors - 1) * FLOOR + 1 : null;
}

/** Outer rings turn one way and holes the other, as the roof needs them. */
const oriented = (polygon: Pt[][]): Paths =>
	polygon
		.map(toPath)
		.filter((p) => p.length > 2 && Math.abs(area(p)) > 0.5)
		.map((p, i) => (area(p) > 0 === (i === 0) ? p : [...p].reverse()));

function shellsOf(row: Row, part: boolean): Shell[] {
	return polygonsOf(row.geometry).flatMap((polygon, i) => {
		const rings = oriented(polygon);
		if (!rings.length) return [];
		const b = boundsOf(rings);
		const centre: Pt = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
		if (!inBox(centre[0], centre[1], WORLD)) return [];
		const top = heightOf(row);
		return [
			{
				id: `${row.id}.${i}`,
				row,
				rings,
				centre,
				size: rings.reduce((n, r) => n + area(r), 0),
				core: inBox(centre[0], centre[1], CORE),
				part,
				bottom: num(row.min_height) ?? 0,
				top: top ?? 0,
				guessed: top === null
			}
		];
	});
}

/** Buildings without a mapped height take the middle one of their nearest neighbours. */
function guess(shells: Shell[]): void {
	const CELL = 90;
	const cell = (s: Shell, i = 0, j = 0) =>
		`${Math.floor(s.centre[0] / CELL) + i},${Math.floor(s.centre[1] / CELL) + j}`;
	const known = new Map<string, number[]>();
	for (const s of shells)
		if (!s.guessed && !s.part && s.size > 60)
			known.set(cell(s), [...(known.get(cell(s)) ?? []), s.top]);
	const around = (s: Shell, reach: number) => {
		const tops: number[] = [];
		for (let i = -reach; i <= reach; i++)
			for (let j = -reach; j <= reach; j++) tops.push(...(known.get(cell(s, i, j)) ?? []));
		return tops.sort((a, b) => a - b);
	};
	for (const s of shells) {
		if (!s.guessed) continue;
		let near = around(s, 1);
		if (near.length < 4) near = around(s, 3);
		const usual = near[near.length >> 1] ?? 16;
		s.top = s.bottom + (s.size < 45 ? 3.2 : Math.max(usual * (s.size < 120 ? 0.6 : 1), 3));
	}
}

export function readShells(): Shell[] {
	const parts = rows('building_part').filter((r) => !r.is_underground);
	const split = new Set(parts.map((p) => p.building_id));
	const whole = rows('building').filter((r) => !r.is_underground && !split.has(r.id));
	const shells = [
		...whole.flatMap((r) => shellsOf(r, false)),
		...parts.flatMap((r) => shellsOf(r, true))
	];
	guess(shells);
	return shells;
}

const PITCHED = new Set(['gabled', 'hipped', 'gambrel', 'mansard', 'saltbox', 'half-hipped']);
const POINTED = new Set(['pyramidal', 'dome', 'onion', 'cone']);

type RoofKind = 'flat' | 'pitched' | 'pointed';
function kindOf(s: Shell): RoofKind {
	const shape = s.row.roof_shape as string | null;
	if (shape && POINTED.has(shape)) return 'pointed';
	if (shape && PITCHED.has(shape)) return 'pitched';
	if (shape || s.part || s.size < 45) return 'flat';
	const modern = ['commercial', 'office', 'retail', 'parking', 'industrial'];
	const flatShare = modern.includes(String(s.row.class)) ? 0.55 : s.core ? 0.12 : 0.3;
	return hash(s.id, 7) < flatShare || s.size > 4500 ? 'flat' : 'pitched';
}

/** 0 for an edge that stands still: against a neighbour, or the short gable end of a free house. */
function speedsOf(s: Shell, near: Neighbours, pointed: boolean): number[][] {
	const lines = linesOf(
		s.rings,
		s.rings.map((r) => r.map(() => 1))
	);
	let at = 0;
	const speeds = s.rings.map((ring) =>
		ring.map((a, i): number => {
			const b = ring[(i + 1) % ring.length]!;
			const l = lines[at++]!;
			return !pointed && near.against(s, a, b, l.nx, l.ny) ? 0 : 1;
		})
	);
	const free = speeds.flat().every((v) => v === 1);
	if (free && !pointed && s.row.roof_shape === 'gabled' && s.rings[0]!.length === 4)
		speeds[0] = gableEnds(s.rings[0]!);
	if (speeds.flat().every((v) => v === 0)) return speeds.map((r) => r.map(() => 1));
	return speeds;
}

function gableEnds(ring: Path): number[] {
	const len = ring.map((a, i): number => {
		const b = ring[(i + 1) % 4]!;
		return Math.hypot(b.X - a.X, b.Y - a.Y);
	});
	const acrossFirst = len[0]! + len[2]! < len[1]! + len[3]!;
	return acrossFirst ? [0, 1, 0, 1] : [1, 0, 1, 0];
}

export function roofFor(s: Shell, near: Neighbours): { roof: Roof; kind: RoofKind } {
	const kind = kindOf(s);
	const body = s.top - s.bottom;
	if (kind === 'flat' || body < 2.5) return { roof: flatRoof(s.rings), kind: 'flat' };
	const speeds = speedsOf(s, near, kind === 'pointed');
	const b = boundsOf(s.rings);
	const half = Math.min(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
	const mapped = num(s.row.roof_height);
	const steep =
		kind === 'pointed' ? Math.min((mapped ?? half * 1.4) / Math.max(half, 0.5), 7) : 0.95;
	const roof = pitchedRoof(s.rings, speeds, {
		slope: steep,
		step: s.core ? 0.9 : 3,
		maxHeight: kind === 'pointed' ? (mapped ?? half * 1.4) : Math.min(8, body * 0.55)
	});
	return { roof, kind };
}

type Out = {
	info: number[];
	tint: number[];
	rings: number[];
	points: number[];
	roofAt: number[];
	roofXZ: number[];
	roofY: number[];
	roofIndex: number[];
	names: { i: number; name: string }[];
	counts: { surveyed: number; guessed: number; roofs: Record<RoofKind, number> };
};

function add(out: Out, s: Shell, near: Neighbours, ground: HeightAt): void {
	const { roof, kind } = roofFor(s, near);
	const lowest = Math.min(...s.rings[0]!.map((p) => ground(p.X / 1000, p.Y / 1000)));
	// A mapped height includes the roof; floors do not.
	const withRoof = num(s.row.height) === s.top;
	const eaves = Math.max(withRoof ? s.top - roof.top : s.top, s.bottom + 1);
	const i = out.info.length / 6;
	out.info.push(lowest, s.bottom, eaves, eaves + roof.top, s.core ? 1 : 0, hash(s.id, 3));
	out.tint.push(...wallColour(s), ...roofColour(s, kind));
	out.rings.push(i, s.rings.length);
	for (const ring of s.rings) {
		out.rings.push(ring.length);
		for (const p of ring) out.points.push(Math.round(p.X / 10), Math.round(p.Y / 10));
	}
	const base = out.roofY.length;
	out.roofAt.push(base, out.roofIndex.length);
	for (const v of roof.xz) out.roofXZ.push(Math.round(v * 100));
	for (const h of roof.h) out.roofY.push(Math.round(h * 100));
	for (const t of roof.index) out.roofIndex.push(t);
	out.counts.roofs[kind]++;
	if (s.guessed) out.counts.guessed++;
	else out.counts.surveyed++;
	const name = s.row.names?.primary;
	if (name && s.core) out.names.push({ i, name });
}

/** Every named building of the centre at the middle of its outline, split into parts or not. */
function places(): { name: string; x: number; z: number }[] {
	return rows('building').flatMap((row) => {
		const name = row.names?.primary;
		const outer = polygonsOf(row.geometry)[0]?.[0];
		if (!name || !outer) return [];
		const b = boundsOf([toPath(outer)]);
		const [x, z] = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
		return inBox(x, z, CORE)
			? [{ name, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }]
			: [];
	});
}

export function bakeBuildings(ground: HeightAt): { arrays: Arrays; meta: object } {
	const shells = readShells();
	const near = new Neighbours(shells);
	const out: Out = {
		info: [],
		tint: [],
		rings: [],
		points: [],
		roofAt: [],
		roofXZ: [],
		roofY: [],
		roofIndex: [],
		names: [],
		counts: { surveyed: 0, guessed: 0, roofs: { flat: 0, pitched: 0, pointed: 0 } }
	};
	for (const s of shells) add(out, s, near, ground);
	out.roofAt.push(out.roofY.length, out.roofIndex.length);
	return {
		meta: {
			count: shells.length,
			core: shells.filter((s) => s.core).length,
			names: out.names,
			places: places(),
			...out.counts
		},
		arrays: {
			info: new Float32Array(out.info),
			tint: new Uint8Array(out.tint),
			rings: new Uint16Array(out.rings),
			points: new Int32Array(out.points),
			roofAt: new Uint32Array(out.roofAt),
			roofXZ: new Int32Array(out.roofXZ),
			roofY: new Int16Array(out.roofY),
			roofIndex: new Uint16Array(out.roofIndex)
		}
	};
}
