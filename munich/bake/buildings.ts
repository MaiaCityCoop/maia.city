// Every building of the map as walls and a roof. Heights come from the best source there is:
// a surveyed height, else the mapped floors, else the neighbours; a machine-estimated height counts
// only when no floors are mapped, because the two often contradict each other.
import { CORE, inBox, WORLD, type Pt } from '../city/geo';
import type { HeightAt } from '../city/height';
import type { Arrays } from '../city/pack';
import { apart, modelled, onBank, restOf, settle } from './apart';
import { area, boundsOf, toPath, type Paths } from './clip';
import { flatRoof, linesOf, pitchedRoof, type Roof, type RoofPlan } from './roof';
import { countRoofs } from './roofcount';
import { hash, polygonsOf, rows, type Row } from './source';
import { FACING, Neighbours, party, Streets, type Run } from './neighbours';
import { solid } from './slivers';
import { isHut, isModern, styleOf, wallColour } from './colours';
import { kindOf, plain, planOf, roofColour, speedsOf, type RoofKind } from './roofing';
import { waveLand } from '../engine/eisbach/seam';
import { STYLES, type Style } from '../engine/facades/styles';
import { seamed } from '../engine/lake/seam';
import { bakeYards } from './yards';

type Source = { property: string; dataset: string };
export type Shell = {
	id: string;
	/** What chances about its look hang on: all parts of one building draw the same ones. */
	dice: string;
	/** What the map says about it; a part answers with its building where it says nothing itself. */
	row: Row;
	/** The largest part of the building this one is a part of. */
	lead?: Shell;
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
	// A single storey is a stall or a pavilion, without the attic wall of a house.
	if (floors === 1) return 4.1;
	return floors ? GROUND_FLOOR + (floors - 1) * FLOOR + 1 : null;
}

/** Outer rings turn one way and holes the other, as the roof needs them. */
const oriented = (polygon: Pt[][]): Paths =>
	polygon
		.map(toPath)
		.filter((p) => p.length > 2 && Math.abs(area(p)) > 0.5)
		.map((p, i) => (area(p) > 0 === (i === 0) ? p : [...p].reverse()));

/** What a mapper wrote on the building and not again on each of its parts. */
const INHERITED = ['class', 'subtype', 'facade_material', 'facade_color', 'roof_color'];

function inherit(part: Row, whole: Row | undefined): Row {
	const row = { ...part };
	for (const key of INHERITED) row[key] ??= whole?.[key];
	return row;
}

/** A part over a passage says from which floor on it exists, not how high that is. */
const bottomOf = (row: Row, top: number | null) => {
	const floor = num(row.min_floor);
	const low = num(row.min_height) ?? (floor ? GROUND_FLOOR + (floor - 1) * FLOOR : 0);
	return top !== null && low > top - 2 ? (num(row.min_height) ?? 0) : low;
};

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
				dice: part ? String(row.building_id) : `${row.id}.${i}`,
				row,
				rings,
				centre,
				size: rings.reduce((n, r) => n + area(r), 0),
				core: inBox(centre[0], centre[1], CORE),
				part,
				bottom: bottomOf(row, top),
				top: top ?? 0,
				guessed: top === null
			}
		];
	});
}

/** How high the walls go: a mapped height reaches the ridge, counted floors end at the eaves. */
const wallTop = (s: Shell) =>
	num(s.row.height) === s.top && s.row.roof_shape !== 'flat'
		? s.top - Math.min(s.top * 0.25, 5)
		: s.top;

/** Buildings without a mapped height take the middle one of their nearest neighbours. */
function guess(shells: Shell[]): void {
	const CELL = 90;
	const cell = (s: Shell, i = 0, j = 0) =>
		`${Math.floor(s.centre[0] / CELL) + i},${Math.floor(s.centre[1] / CELL) + j}`;
	const known = new Map<string, number[]>();
	for (const s of shells)
		if (!s.guessed && !s.part && s.size > 60)
			known.set(cell(s), [...(known.get(cell(s)) ?? []), wallTop(s)]);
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
		const hut = s.size < 45 || isHut(s);
		s.top = s.bottom + (hut ? 3.2 : Math.max(usual * (s.size < 120 ? 0.6 : 1), 3));
	}
}

/** Parts of one building know the largest of them, whose style and paint they share. */
function lead(shells: Shell[]): void {
	const leads = new Map<string, Shell>();
	const bulk = (s: Shell) => s.size * (s.top - s.bottom);
	for (const s of shells)
		if (s.part && bulk(s) > bulk(leads.get(s.dice) ?? { ...s, size: 0 })) leads.set(s.dice, s);
	for (const s of shells) if (s.part) s.lead = leads.get(s.dice);
}

export function readShells(): Shell[] {
	const parts = rows('building_part').filter((r) => !r.is_underground);
	const split = new Set(parts.map((p) => p.building_id));
	const all = rows('building');
	const whole = all.filter((r) => !r.is_underground && !split.has(r.id));
	const byId = new Map(all.map((r) => [r.id, r]));
	const pieces = parts.flatMap((r) => shellsOf(inherit(r, byId.get(String(r.building_id))), true));
	const divided = all.filter((r) => !r.is_underground && split.has(r.id));
	const drawn = [
		...whole.flatMap((r) => shellsOf(r, false)),
		...pieces,
		...restOf(
			divided.flatMap((r) => shellsOf(r, false)),
			pieces
		)
	];
	guess(drawn);
	lead(drawn);
	const shells = apart(drawn, modelled(drawn));
	const near = new Neighbours(shells);
	// A small house that stands alone and that nobody measured is a market stall or a pavilion.
	const alone = (s: Shell) => s.guessed && !s.part && s.size < 170 && !touches(s, near);
	for (const s of shells) if (alone(s)) s.top = s.bottom + 3.7 + hash(s.id, 8) * 0.7;
	return shells;
}

const touches = (s: Shell, near: Neighbours) =>
	wallsOf(s, near).some((ring) => ring.some((w) => w.runs.some((r) => r.other)));

type Wall = { nx: number; ny: number; runs: Run[] };

/** What touches each edge of each ring. */
function wallsOf(s: Shell, near: Neighbours): Wall[][] {
	const lines = linesOf(
		s.rings,
		s.rings.map((r) => r.map(() => 1))
	);
	let at = 0;
	return s.rings.map((ring) =>
		ring.map((a, i): Wall => {
			const { nx, ny } = lines[at++]!;
			return { nx, ny, runs: near.along(s, a, ring[(i + 1) % ring.length]!, nx, ny) };
		})
	);
}

/** Metres of wall a house needs under its roof, or it looks sunk into the ground. */
const DOOR = 2.6;
/** A mapped height holds the roof as well: a low, wide house gets a low roof and keeps its doors. */
function overDoors(plan: RoofPlan, s: Shell, reach: number): RoofPlan {
	const room = Math.max(s.top - s.bottom - DOOR, 0.5);
	if (s.part || num(s.row.height) !== s.top || plan.maxHeight <= room) return plan;
	return { ...plan, maxHeight: room, slope: Math.min(plan.slope, room / reach), bends: [] };
}

export function roofFor(
	s: Shell,
	walls: Wall[][],
	style: Style
): { roof: Roof; kind: RoofKind; plan?: RoofPlan } {
	const kind = kindOf(s);
	const flat = () => ({
		// A parapet is seen from the houses next door; outside the centre it would only cost.
		roof: flatRoof(s.rings, s.core && s.size > 60 && !s.part ? 0.45 : 0),
		kind: 'flat' as const
	});
	if (kind === 'flat' || s.top - s.bottom < 2.5) return flat();
	const joined = walls.map((ring) => ring.map((w) => party(s, w.runs)));
	const walks = speedsOf(s, joined, kind);
	const small = kind === 'pointed' || s.size < 30;
	const { rings, speeds } = small ? { rings: s.rings, speeds: walks } : plain(s.rings, walks);
	const reach = pitchedRoof(rings, speeds, { slope: 1, maxHeight: 200 }).reach;
	if (reach < 0.8) return flat();
	const moving = linesOf(rings, speeds).filter((l) => l.speed);
	const twoSided = moving.some((a) => moving.some((b) => a.nx * b.nx + a.ny * b.ny < -0.6));
	const plan = overDoors(planOf(s, kind, style, reach, twoSided), s, reach);
	return { roof: pitchedRoof(rings, speeds, plan), kind, plan };
}

type Out = {
	info: number[];
	tint: number[];
	style: number[];
	rings: number[];
	points: number[];
	runs: number[];
	run: number[];
	roofAt: number[];
	roofXZ: number[];
	roofY: number[];
	roofIndex: number[];
	names: { i: number; name: string }[];
	counts: { surveyed: number; guessed: number; roofs: Record<RoofKind, number> };
};
export type House = {
	s: Shell;
	style: Style;
	walls: Wall[][];
	roof: Roof;
	kind: RoofKind;
	plan?: RoofPlan;
	ground: number;
	eaves: number;
};

/** Everything about a building but what its neighbours hide of it. */
export function houseOf(s: Shell, near: Neighbours, ground: HeightAt): House {
	const style = styleOf(s);
	const walls = wallsOf(s, near);
	const { roof, kind, plan } = roofFor(s, walls, style);
	const feet = s.rings[0]!.map((p) => ground(p.X / 1000, p.Y / 1000)).sort((a, b) => a - b);
	// A mapped height includes the roof; floors do not.
	const withRoof = num(s.row.height) === s.top;
	const mapped = Math.max(withRoof ? s.top - roof.top : s.top, s.bottom + 1);
	const eaves = s.part ? mapped : onBank(mapped, feet.at(-1)! - feet[0]!);
	return { s, style, walls, roof, kind, plan, ground: feet[0]!, eaves };
}

/** Per edge: how many stretches it has, and for each its end, what covers it and what it faces. */
function addRuns(
	out: Out,
	h: House,
	houses: Map<Shell, House>,
	near: Neighbours,
	streets: Streets
) {
	h.walls.forEach((ring, r) =>
		ring.forEach(({ nx, ny, runs }, i) => {
			const a = h.s.rings[r]![i]!;
			const b = h.s.rings[r]![(i + 1) % ring.length]!;
			out.runs.push(runs.length);
			let from = 0;
			for (const { end, other } of runs) {
				const o = other && houses.get(other);
				const t = (from + end) / 2;
				const hidden = o && near.hides(h.s, o.s, a, b, t, nx, ny);
				const cover = hidden ? Math.max(o.ground + o.eaves - h.ground, 0) : 0;
				const [x, z] = [(a.X + (b.X - a.X) * t) / 1000, (a.Y + (b.Y - a.Y) * t) / 1000];
				const facing = o ? 'joined' : streets.facing(h.s, x, z, -nx, -ny, near);
				out.run.push(
					Math.round(end * 65535),
					Math.min(Math.round(cover * 100), 65535),
					FACING.indexOf(facing)
				);
				from = end;
			}
		})
	);
}

function add(out: Out, h: House): void {
	const { s, roof, kind, style, ground, eaves } = h;
	const i = out.info.length / 6;
	const { cover, rgb } = roofColour(s, kind);
	out.info.push(ground, s.bottom, eaves, eaves + roof.top, s.core ? 1 : 0, hash(s.dice, 3));
	out.tint.push(...wallColour(s, style), ...rgb);
	out.style.push(STYLES.indexOf(style), num(s.row.num_floors) ?? 0, cover, isModern(s) ? 1 : 0);
	out.rings.push(i, s.rings.length);
	for (const ring of s.rings) {
		out.rings.push(ring.length);
		for (const p of ring) out.points.push(Math.round(p.X / 10), Math.round(p.Y / 10));
	}
	const base = out.roofY.length;
	out.roofAt.push(base, out.roofIndex.length);
	for (const v of roof.xz) out.roofXZ.push(Math.round(v * 100));
	for (const v of roof.h) out.roofY.push(Math.round(v * 100));
	for (const t of solid(roof)) out.roofIndex.push(t);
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

const empty = (): Out => ({
	info: [],
	tint: [],
	style: [],
	rings: [],
	points: [],
	runs: [],
	run: [],
	roofAt: [],
	roofXZ: [],
	roofY: [],
	roofIndex: [],
	names: [],
	counts: { surveyed: 0, guessed: 0, roofs: { flat: 0, pitched: 0, pointed: 0 } }
});

export function bakeBuildings(bare: HeightAt): { arrays: Arrays; meta: object } {
	// The city bends its land where the lake and the wave begin; houses stand on what is bent.
	const ground = waveLand(seamed(bare));
	const shells = readShells();
	const near = new Neighbours(shells);
	const streets = new Streets();
	const houses = new Map(shells.map((s) => [s, houseOf(s, near, ground)]));
	settle(houses.values());
	const out = empty();
	for (const h of houses.values()) {
		add(out, h);
		addRuns(out, h, houses, near, streets);
	}
	out.roofAt.push(out.roofY.length, out.roofIndex.length);
	const yards = bakeYards(shells.filter((s) => s.bottom < 2.5));
	return {
		meta: {
			count: shells.length,
			core: shells.filter((s) => s.core).length,
			names: out.names,
			places: places(),
			pitches: countRoofs(houses),
			...out.counts
		},
		arrays: {
			info: new Float32Array(out.info),
			tint: new Uint8Array(out.tint),
			style: new Uint8Array(out.style),
			rings: new Uint16Array(out.rings),
			points: new Int32Array(out.points),
			runs: new Uint8Array(out.runs),
			run: new Uint16Array(out.run),
			roofAt: new Uint32Array(out.roofAt),
			roofXZ: new Int32Array(out.roofXZ),
			roofY: new Int16Array(out.roofY),
			roofIndex: new Uint16Array(out.roofIndex),
			// Centimetres; a shed is where it stands and how high the ground is there, its turn in
			// milliradians, its three sizes and its kind.
			yardTrees: new Int32Array(yards.trees.flatMap((p) => p.map((v) => Math.round(v * 100)))),
			sheds: new Int32Array(
				yards.sheds.flatMap(({ at, turn, size, kind }) => [
					...[...at, ground(...at)].map((v) => Math.round(v * 100)),
					Math.round(turn * 1000),
					...size.map((v) => Math.round(v * 100)),
					kind
				])
			)
		}
	};
}
