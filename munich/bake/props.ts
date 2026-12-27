// Everything that stands on the ground at one mapped point: trees first of all, then the street's
// furniture. Rows of trees and woods are filled in at natural distances; no trunk is left in a
// house or on a carriageway. Hedges, shrubs and flower beds follow as areas.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CORE, inBox, WORLD, type Pt } from '../city/geo';
import { PROPS, type Prop } from '../city/layers';
import { readOutlines, Walls, within } from '../city/outlines';
import { unpack, type Arrays } from '../city/pack';
import { covered } from '../engine/giesing/plan';
import { choose, grown, named, type Place, type Seat, type Tree } from '../engine/plants/census';
import { SPECIES } from '../engine/plants/species';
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

/** Things in cells of a grid, to ask what is near a point. */
class Near<T> {
	private cells = new Map<string, T[]>();
	constructor(private size: number) {}
	add([x, z]: Pt, item: T): void {
		const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
		const cell = this.cells.get(key);
		if (cell) cell.push(item);
		else this.cells.set(key, [item]);
	}
	/** All within one cell's size of the point, and a few farther. */
	around([x, z]: Pt): T[] {
		const i = Math.floor(x / this.size);
		const j = Math.floor(z / this.size);
		const out: T[] = [];
		for (let a = i - 1; a <= i + 1; a++)
			for (let b = j - 1; b <= j + 1; b++) out.push(...(this.cells.get(`${a},${b}`) ?? []));
		return out;
	}
}

type Edge = { a: Pt; b: Pt; half: number };
/** Puts a line into the grid under every cell it passes. */
function lay(near: Near<Edge>, a: Pt, b: Pt, half: number): void {
	const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6) || 1;
	const edge = { a, b, half };
	for (let i = 0; i <= n; i++)
		near.add([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], edge);
}
/** From the nearest point of an edge to a point. */
function away({ a, b }: Edge, [x, z]: Pt): Pt {
	const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
	const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
	const s = Math.min(Math.max(t, 0), 1);
	return [x - a[0] - dx * s, z - a[1] - dz * s];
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

/** Moves a trunk from the carriageway to its edge, or gives it up when it stands far inside. */
function besideRoad(at: Pt, roads: Near<Edge>): Pt | null {
	let p = at;
	for (let turn = 0; turn < 4; turn++) {
		const hit = roads.around(p).find((e) => Math.hypot(...away(e, p)) < e.half + 0.45);
		if (!hit) return Math.hypot(p[0] - at[0], p[1] - at[1]) < 3.2 ? p : null;
		const off = away(hit, p);
		const d = Math.hypot(...off) || 1e-3;
		const k = (hit.half + 0.5) / d;
		p = [p[0] + off[0] * (k - 1), p[1] + off[1] * (k - 1)];
	}
	return null;
}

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
function before(name: 'buildings' | 'ground'): Arrays {
	const file = new URL(`../assets/${name}.bin`, import.meta.url);
	if (!existsSync(file)) throw new Error(`bake the ${name} first`);
	return unpack(new Uint8Array(gunzipSync(readFileSync(file))).buffer).arrays;
}

function walls(): { walls: Walls; edges: Near<Edge> } {
	const list = readOutlines(before('buildings'));
	const edges = new Near<Edge>(12);
	for (const { ring } of list)
		ring.forEach((p, i) => lay(edges, p, ring[(i + 1) % ring.length]!, 0));
	return { walls: new Walls(list), edges };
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

function bakeTrees(lies: SurfaceAt): { trees: Tree[]; mapped: number } {
	const { found, mapped } = treesOfMap();
	const { walls: houses, edges } = walls();
	const roads = new Near<Edge>(12);
	for (const s of bakeStreets().streets)
		if (DRIVEN.test(s.kind))
			s.line.forEach((p, i) => i && lay(roads, s.line[i - 1]!, p, s.width / 2));
	const placeOf = places();
	const free = found.flatMap((f): Found[] => {
		const beside = besideRoad(f.at, roads);
		const at = beside && rooted(lies, beside);
		return at && houses.roof(...at) === null ? [{ ...f, at }] : [];
	});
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
		if (here && !drownedOf(lies, rings[0]!)) plots.push({ kind, tall, rings });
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
	const { walls: houses } = walls();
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
	const lies = surfacesAt(before('ground'));
	const { trees, mapped } = bakeTrees(lies);
	const bushes = shrubs(lies);
	const plots = bakePlots(trees, lies);
	const out: number[] = [];
	const push = (kind: Prop, [x, z]: Pt) => out.push(PROPS.indexOf(kind), cm(x), cm(z));
	for (const t of trees) push('tree', t.at);
	const counts: Partial<Record<Prop, number>> = { tree: trees.length };
	for (const r of rows('infrastructure')) {
		const kind = CLASS[String(r.class)];
		const p = kind ? pointOf(r.geometry) : null;
		if (!kind || !p || !inBox(p[0], p[1], CORE)) continue;
		push(kind, p);
		counts[kind] = (counts[kind] ?? 0) + 1;
	}
	const kinds: Record<string, number> = {};
	for (const t of trees) kinds[t.species] = (kinds[t.species] ?? 0) + 1;
	return {
		arrays: {
			at: new Int32Array(out),
			trees: sizes(trees),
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
		meta: { counts, mappedTrees: mapped, kinds, bushes: bushes.length, plots: plots.length }
	};
}
