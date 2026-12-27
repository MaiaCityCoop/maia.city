// Everything that stands on the ground at one mapped point: trees first of all, then the street's
// furniture. Rows of trees and woods are filled in at natural distances; no trunk is left in a
// house or on a carriageway. Hedges, shrubs and flower beds follow as areas.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CORE, inBox, WORLD, type Pt } from '../city/geo';
import { heightField, type HeightMeta } from '../city/height';
import { PROPS, type Prop } from '../city/layers';
import { readOutlines, Walls, within } from '../city/outlines';
import { unpack, type Arrays } from '../city/pack';
import { covered } from '../engine/giesing/plan';
import { choose, grown, named, type Place, type Seat, type Tree } from '../engine/plants/census';
import type { Baked } from '../engine/parts';
import { BURIED } from '../engine/people/survey';
import { SPECIES } from '../engine/plants/species';
import { entriesOf } from '../engine/yards/entry';
import { aside, away, beside, type Edge, lay, Near, sweptBy, sweptPaving } from './beside';
import { boundsOf, solids, toPath, toRing, widen, type Path } from './clip';
import { drownedOf, rooted, type SurfaceAt, surfacesAt } from './lies';
import { plotsRound } from './plots';
import { hash, linesOfRow, pointOf, polygonsOf, rows, type Row } from './source';
import { bakeStreets, slice } from './streets';

const CLASS: Record<string, Prop> = {
	street_lamp: 'lamp',
	bench: 'bench',
	waste_basket: 'bin',
	traffic_signals: 'signal',
	bollard: 'bollard',
	fire_hydrant: 'hydrant',
	post_box: 'postbox',
	fountain: 'fountain',
	bicycle_parking: 'bikerack',
	stop_position: 'stop',
	artwork: 'artwork',
	information: 'info',
	manhole: 'manhole'
};
/** Plots of ground with plants on them, by the number the bake stores. */
export const PLOTS = ['hedge', 'flowers', 'parterre'] as const;
type Plot = { kind: (typeof PLOTS)[number]; tall: number; rings: Pt[][] };
type Tags = Record<string, string> | null;
type Found = { at: Pt; tags: Tags; row: number | null };

const tagsOf = (r: Row) => (r.source_tags ?? null) as Tags;
const metres = (text: string | undefined) => {
	const n = Number.parseFloat((text ?? '').replace(',', '.'));
	return Number.isFinite(n) ? n : null;
};

function inPath(ring: Path, x: number, z: number): boolean {
	const X = x * 1000;
	const Y = z * 1000;
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const a = ring[i]!;
		const b = ring[j]!;
		if (a.Y > Y !== b.Y > Y && X < ((b.X - a.X) * (Y - a.Y)) / (b.Y - a.Y) + a.X) hit = !hit;
	}
	return hit;
}

function alongRow(line: Pt[]): Pt[] {
	let total = 0;
	for (let i = 1; i < line.length; i++)
		total += Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]);
	const n = Math.max(1, Math.round(total / 9));
	return Array.from({ length: n + 1 }, (_, i) => slice(line, 0, Math.max(i / n, 1e-6)).at(-1)!);
}

function filled(rings: Path[], id: string, step: number): Pt[] {
	const b = boundsOf(rings);
	const out: Pt[] = [];
	let k = 0;
	for (let x = b.minX; x < b.maxX; x += step)
		for (let z = b.minZ; z < b.maxZ; z += step) {
			const px = x + (hash(id, ++k) - 0.5) * step * 0.7;
			const pz = z + (hash(id, ++k) - 0.5) * step * 0.7;
			if (inPath(rings[0]!, px, pz) && !rings.slice(1).some((h) => inPath(h, px, pz)))
				out.push([px, pz]);
		}
	return out;
}

function spaced(found: Found[], gap: number): Found[] {
	const near = new Near<Pt>(gap);
	return found.filter(({ at }) => {
		if (near.around(at).some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < gap)) return false;
		near.add(at, at);
		return true;
	});
}

const DRIVEN =
	/^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|rail-.*)$/;

const garden = () => plotsRound(bakeStreets().areas.ways);

function treesOfMap(): { found: Found[]; mapped: number } {
	const land = rows('land');
	const mapped = land
		.filter((r) => r.class === 'tree')
		.flatMap((r): Found[] => {
			const at = pointOf(r.geometry);
			return at ? [{ at, tags: tagsOf(r), row: null }] : [];
		});
	const lined = land
		.filter((r) => r.class === 'tree_row')
		.flatMap((r) =>
			linesOfRow(r.geometry)
				.flatMap(alongRow)
				.map((at) => ({ at, tags: tagsOf(r), row: hash(r.id) * 1000 }))
		);
	const woods = land
		.filter((r) => r.subtype === 'forest' && r.geometry.type.includes('Polygon'))
		.flatMap((r) => polygonsOf(r.geometry).flatMap((p) => filled(p.map(toPath), r.id, 8.5)))
		.map((at) => ({ at, tags: null, row: null }));
	// In the gardens of Giesing, which the map leaves empty.
	const own = garden().trees.map((at) => ({ at, tags: null, row: null }));
	const found = spaced([...mapped, ...lined, ...woods, ...own], 2.5);
	const free = found.filter(({ at }) => inBox(at[0], at[1], WORLD) && !covered(at[0], at[1], 3));
	return { found: free, mapped: mapped.length };
}

/** What was baked before: trees must know the houses, the streets and the water. */
function before<M = unknown>(name: string): { arrays: Arrays; meta: M } {
	const file = new URL(`../assets/${name}.bin`, import.meta.url);
	if (!existsSync(file)) throw new Error(`bake the ${name} first`);
	return unpack<M>(new Uint8Array(gunzipSync(readFileSync(file))).buffer);
}

type Point = { kind: Prop; at: Pt };
/** Metres round the middle of a thing that have to be free of traffic. What is not named here lies
 * flat, or is moved by whoever draws it (a signal goes to its kerb, a stop to its platform). */
const ROOM: Partial<Record<Prop, number>> = {
	lamp: 0.35,
	bench: 1.15,
	bin: 0.5,
	bollard: 0.3,
	postbox: 0.6,
	bikerack: 2.8,
	info: 0.6,
	artwork: 1
};

/** Everything the map has at one point of the centre, as it stands there. */
function mappedPoints(): Point[] {
	return rows('infrastructure').flatMap((r): Point[] => {
		const kind = CLASS[String(r.class)];
		const at = kind ? pointOf(r.geometry) : null;
		return kind && at && inBox(at[0], at[1], CORE) ? [{ kind, at }] : [];
	});
}
const pointsOf = (list: readonly Point[]) =>
	list.flatMap(({ kind, at }) => [PROPS.indexOf(kind), cm(at[0]), cm(at[1])]);

/** The one register of what trees and furniture must keep out of. */
function townOf(lies: SurfaceAt, points: readonly Point[]) {
	const buildings = before('buildings');
	const list = readOutlines(buildings.arrays);
	const [houses, walls] = [new Walls(list), new Near<Edge>(12)];
	for (const { ring, bottom } of list)
		if (bottom < 2.5) ring.forEach((p, i) => lay(walls, p, ring[(i + 1) % ring.length]!, 0));
	const roads = new Near<Edge>(12);
	for (const s of bakeStreets().streets)
		if (DRIVEN.test(s.kind))
			s.line.forEach((p, i) => i && lay(roads, s.line[i - 1]!, p, s.width / 2));
	const land = before<HeightMeta>('terrain');
	const height = heightField(land.meta, land.arrays.cm as Int16Array);
	const props = { arrays: { at: new Int32Array(pointsOf(points)) }, meta: {} };
	const files = { ground: before('ground'), streets: before('streets'), lines: before('lines') };
	const entry = entriesOf(buildings.arrays, 1.2, 0.3);
	return {
		...{ lies, roads, walls },
		swept: sweptBy({ ...files, buildings, props } as unknown as Baked, height, houses),
		open: ([x, z]: Pt) => houses.roof(x, z) === null && !entry(x, z)
	};
}
type Town = ReturnType<typeof townOf>;

/** Half as long as each thing is: so far from its middle nothing else may begin. */
const HALF: Partial<Record<Prop, number>> = {
	...{ bikerack: 1.5, bench: 0.95, fountain: 1.5, artwork: 0.6, tree: 0.35, postbox: 0.35 },
	...{ hydrant: 0.2, info: 0.3, bin: 0.28, lamp: 0.12, bollard: 0.12 }
};

/** The mapped furniture out of everybody's way and out of each other, the long things first. What
 * lies under the street stays what it is: its list (people/survey.ts) knows it by its place. */
function furniture(town: Town, trees: readonly Tree[], points: readonly Point[]): Point[] {
	const buried = new Set<string>();
	for (let i = 0; i < BURIED.length; i += 3) buried.add(BURIED.slice(i, i + 3).join());
	const set = new Near<{ at: Pt; half: number }>(3);
	const free = (at: Pt, half: number) =>
		!set.around(at).some((o) => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < o.half + half);
	const put = aside(town, free);
	const out = new Map<Point, Point>();
	for (const { at } of trees) if (inBox(at[0], at[1], CORE)) set.add(at, { at, half: HALF.tree! });
	for (const p of [...points].sort((a, b) => (HALF[b.kind] ?? 9) - (HALF[a.kind] ?? 9))) {
		const [room, half] = [ROOM[p.kind], HALF[p.kind]];
		if (buried.has(pointsOf([p]).join()) || !half) continue;
		const at = room ? put(p.at, room, half) : p.at;
		set.add(at, { at, half });
		out.set(p, { ...p, at });
	}
	return points.map((p) => out.get(p) ?? p);
}

type Area = { place: Place; rings: Pt[][]; box: ReturnType<typeof boundsOf> };
const areas = (list: Row[], place: Place): Area[] =>
	list
		.flatMap((r) => polygonsOf(r.geometry))
		.map((rings) => ({ place, rings, box: boundsOf(rings.map(toPath)) }));

function places(): (at: Pt) => Place {
	const use = rows('land_use');
	const of = (list: Row[], ...classes: string[]) =>
		list.filter((r) => classes.includes(String(r.class)) && r.geometry.type.includes('Polygon'));
	const river = rows('water').filter((r) => r.subtype === 'river');
	const list = [
		...areas(of(rows('land'), 'wood', 'forest'), 'wood'),
		...areas(of(use, 'park', 'garden', 'cemetery'), 'garden'),
		...areas(of(use, 'pedestrian', 'plaza'), 'square'),
		...areas(of(use, 'residential', 'school', 'commercial', 'hospital'), 'yard')
	];
	const banks = new Near<Edge>(45);
	for (const r of river)
		for (const line of [...linesOfRow(r.geometry), ...polygonsOf(r.geometry).flat()])
			for (let i = 1; i < line.length; i++) lay(banks, line[i - 1]!, line[i]!, 0);
	return (at) => {
		if (banks.around(at).some((e) => Math.hypot(...away(e, at)) < 38)) return 'river';
		const hit = list.find((a) => inBox(at[0], at[1], a.box) && within(a.rings[0]!, at[0], at[1]));
		return hit?.place ?? 'street';
	};
}

function bakeTrees(town: Town): { trees: Tree[]; mapped: number } {
	const { found, mapped } = treesOfMap();
	const { roads, walls: edges } = town;
	const placeOf = places();
	const stand = beside(town);
	const free = spaced(
		found.flatMap((f): Found[] => {
			const at = stand(f.at);
			return at ? [{ ...f, at }] : [];
		}),
		1.2
	);
	const trunks = new Near<Pt>(14);
	for (const { at } of free) trunks.add(at, at);
	const alleys = inHofgarten();
	const seats = free.map(({ at, tags, row }): Seat => {
		const others = trunks.around(at).filter((p) => p !== at);
		const place = placeOf(at);
		const kind = named(tags) ?? (alleys(at) ? 'clipped' : null);
		return {
			at,
			named: kind,
			row,
			// A street tree's crown stands over the street; one behind the houses is in a yard.
			place: place === 'yard' && roads.around(at).length ? 'street' : place,
			room: Math.min(...others.map((p) => Math.hypot(p[0] - at[0], p[1] - at[1])), 14),
			wall: Math.min(...edges.around(at).map((e) => Math.hypot(...away(e, at))), 12),
			girth: metres(tags?.circumference),
			mappedTall: metres(tags?.height)
		};
	});
	const told = new Near<Seat>(40);
	for (const s of seats) if (s.named && s.named !== 'clipped') told.add(s.at, s);
	return {
		mapped,
		trees: seats.map((s) => grown(s, choose(s, told.around(s.at)[0]?.named ?? null)))
	};
}

const HOFGARTEN: Pt = [335.5, -616.5];

/** The Hofgarten's inner rows: two rings of trees around the lawns, square to the arcades. */
function inHofgarten(): (at: Pt) => boolean {
	const turn = Math.atan2(52, 170);
	return ([x, z]) => {
		const [dx, dz] = [x - HOFGARTEN[0], z - HOFGARTEN[1]];
		const u = Math.abs(dx * Math.cos(turn) + dz * Math.sin(turn));
		const v = Math.abs(-dx * Math.sin(turn) + dz * Math.cos(turn));
		return u < 92 && v < 100;
	};
}

const RISE: Record<Plot['kind'], number> = { hedge: 1.3, flowers: 0.3, parterre: 0.3 };

function bakePlots(trees: Tree[], lies: SurfaceAt): Plot[] {
	const plots: Plot[] = [];
	const put = (kind: Plot['kind'], rings: Pt[][], tall = RISE[kind]) => {
		const here = inBox(rings[0]![0]![0], rings[0]![0]![1], WORLD);
		if (here && !drownedOf(lies, rings[0]!, kind === 'hedge')) plots.push({ kind, tall, rings });
	};
	for (const { ring, tall } of garden().hedges) put('hedge', [ring], tall);
	for (const r of rows('infrastructure')) {
		if (r.class !== 'hedge') continue;
		const tags = tagsOf(r);
		const tall = Math.min(Math.max(metres(tags?.height) ?? 0.9 + hash(r.id) * 1, 0.5), 3);
		for (const line of linesOfRow(r.geometry))
			for (const solid of solids(widen(line, 0.7 + hash(r.id, 1) * 0.4, 0.2, false)))
				put('hedge', solid.map(toRing), tall);
		for (const rings of polygonsOf(r.geometry))
			for (const solid of solids(rings.map(toPath))) put('hedge', solid.map(toRing), tall);
	}
	for (const r of rows('land_use')) {
		if (r.class === 'flowerbed') for (const p of polygonsOf(r.geometry)) put('flowers', p);
		if (r.class !== 'grass') continue;
		for (const rings of polygonsOf(r.geometry)) {
			const b = boundsOf([toPath(rings[0]!)]);
			const middle: Pt = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
			const lawn = !trees.some((t) => within(rings[0]!, t.at[0], t.at[1]));
			if (lawn && Math.hypot(middle[0] - HOFGARTEN[0], middle[1] - HOFGARTEN[1]) < 82)
				put('parterre', rings);
		}
	}
	return plots;
}

function shrubs(lies: SurfaceAt): Tree[] {
	const land = rows('land');
	const points = land
		.filter((r) => r.class === 'shrub')
		.flatMap((r) => (pointOf(r.geometry) ? [pointOf(r.geometry)!] : []));
	const areas = land
		.filter((r) => r.class === 'scrub' || r.class === 'shrubbery')
		.flatMap((r) => polygonsOf(r.geometry).flatMap((p) => filled(p.map(toPath), r.id, 2.6)));
	const houses = new Walls(readOutlines(before('buildings').arrays));
	return [...points, ...areas, ...garden().bushes]
		.flatMap((p) => {
			const at = rooted(lies, p, 0.5);
			return at ? [at] : [];
		})
		.filter((p) => inBox(p[0], p[1], WORLD) && houses.roof(...p) === null)
		.map((at) =>
			grown(
				{
					at,
					named: 'bush',
					row: null,
					place: 'garden',
					room: 4,
					wall: 4,
					girth: null,
					mappedTall: null
				},
				'bush'
			)
		);
}

const cm = (n: number) => Math.round(n * 100);
/** Species, height and crown width in tenths of a metre, one after the other. */
const sizes = (list: Tree[]) =>
	new Uint16Array(
		list.flatMap((t) => [
			SPECIES.indexOf(t.species),
			Math.round(t.tall * 10),
			Math.round(t.wide * 10)
		])
	);

export function bakeProps(): { arrays: Arrays; meta: object } {
	const lies = surfacesAt(before('ground').arrays);
	const mappedAs = mappedPoints();
	const town = townOf(lies, mappedAs);
	const { trees, mapped } = bakeTrees(town);
	const bushes = shrubs(lies);
	const plots = bakePlots(trees, lies);
	const points = furniture(town, trees, mappedAs);
	const counts: Partial<Record<Prop, number>> = { tree: trees.length };
	for (const { kind } of points) counts[kind] = (counts[kind] ?? 0) + 1;
	const moved = points.filter((p, i) => p.at !== mappedAs[i]!.at).length;
	const kinds: Record<string, number> = {};
	for (const t of trees) kinds[t.species] = (kinds[t.species] ?? 0) + 1;
	return {
		arrays: {
			at: new Int32Array(
				pointsOf([...trees.map(({ at }): Point => ({ kind: 'tree', at })), ...points])
			),
			trees: sizes(trees),
			swept: sweptPaving(town.swept, lies),
			bushAt: new Int32Array(bushes.flatMap((b) => b.at.map(cm))),
			bushes: sizes(bushes),
			// Kind, height in centimetres, number of rings, then the points of each ring.
			plots: new Uint16Array(
				plots.flatMap((p) => [
					PLOTS.indexOf(p.kind),
					cm(p.tall),
					p.rings.length,
					...p.rings.map((r) => r.length)
				])
			),
			plotAt: new Int32Array(plots.flatMap((p) => p.rings.flat().flatMap((q) => q.map(cm))))
		},
		meta: { counts, moved, mappedTrees: mapped, kinds, bushes: bushes.length, plots: plots.length }
	};
}
