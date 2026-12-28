// What lies where, before anything is cut: every surface of the map as shapes of one kind.
import type { Pt } from '../../../city/geo';
import { area, combine, MM, toPath, widen, type Paths } from '../../../bake/clip';
import { plotsRound } from '../../../bake/plots';
import { linesOfRow, polygonsOf, rows, type Row } from '../../../bake/source';
import { inCore, TRAM_BED, type Plan, type Way } from '../../../bake/streets';
import { GAUGE, GROOVE, type Kind, RAIL_HEAD } from '../kinds';
import { type Shape, shapeOf, Shelf } from './carriage';
import { drives, Joints } from './joints';
import { crossingsOf, type Crossing, marksOf } from './marks';
import { bar, beside, clean, grow } from './shapes';
import { tramLines } from './tramlines';

export type Shapes = {
	of: Map<Kind, Shelf>;
	/** Carriageways and sunken tracks: what lies a kerb's height lower. */
	low: Shelf;
	trams: Shelf;
	platforms: Shelf;
	squares: Pt[][];
	streams: Pt[][];
	crossings: Crossing[];
};

const GREENS: Record<string, Kind> = {
	grass: 'grass',
	park: 'grass',
	garden: 'grass',
	meadow: 'grass',
	flowerbed: 'grass',
	cemetery: 'grass',
	recreation_ground: 'grass',
	village_green: 'grass',
	allotments: 'grass',
	plant_nursery: 'grass',
	greenhouse_horticulture: 'grass',
	grassland: 'grass',
	grave_yard: 'grass',
	farmland: 'grass',
	greenfield: 'grass',
	traffic_island: 'plates',
	wood: 'wood',
	forest: 'wood',
	scrub: 'wood',
	shrubbery: 'wood',
	shingle: 'sand',
	construction: 'sand',
	brownfield: 'sand',
	farmyard: 'sand',
	pitch: 'sand',
	playground: 'sand',
	track: 'sand'
};
const PAVED: Record<string, Kind> = {
	sett: 'setts',
	cobblestone: 'setts',
	concrete: 'plates',
	asphalt: 'yard',
	fine_gravel: 'gravel',
	gravel: 'gravel',
	metal_grid: 'plates'
};
const RIVER_WIDTH: Record<string, number> = { river: 14, stream: 3.5, canal: 6, ditch: 1.5 };

export const tagsOf = (row: Row): Record<string, string> => {
	const tags = row.source_tags as [string, string][] | Record<string, string> | null;
	return Array.isArray(tags) ? Object.fromEntries(tags) : (tags ?? {});
};
/** An area of the map; far out its outline may be a hand's width to an arm's length off. */
const areaOf = (row: Row): Paths => {
	const paths = polygonsOf(row.geometry).flatMap((p) => p.map(toPath));
	return combine('union', clean(paths, paths.some((p) => inCore(p.map(at))) ? 0.05 : 0.6));
};
const at = (p: { X: number; Y: number }): Pt => [p.X / MM, p.Y / MM];
const isArea = (row: Row) => row.geometry.type.includes('Polygon');

class Heap {
	private lists = new Map<Kind, Shape[]>();
	put(kind: Kind, paths: Paths): void {
		if (!paths.length) return;
		const list = this.lists.get(kind);
		if (list) list.push(shapeOf(paths));
		else this.lists.set(kind, [shapeOf(paths)]);
	}
	shelves(): Map<Kind, Shelf> {
		return new Map([...this.lists].map(([kind, list]) => [kind, new Shelf(list)]));
	}
	of = (kind: Kind): Shape[] => this.lists.get(kind) ?? [];
}

function land(heap: Heap): Pt[][] {
	const squares: Pt[][] = [];
	for (const row of [...rows('land_use'), ...rows('land')]) {
		if (!isArea(row)) continue;
		const green = GREENS[String(row.class)];
		if (green) heap.put(green, areaOf(row));
		if (row.class !== 'pedestrian' && row.class !== 'plaza') continue;
		heap.put(PAVED[tagsOf(row).surface ?? ''] ?? 'slabs', areaOf(row));
		squares.push(...polygonsOf(row.geometry).map((rings) => rings[0]!));
	}
	return squares;
}

/** Water that lies open: most of the old town streams run in pipes under the streets today. */
function water(heap: Heap): Pt[][] {
	const streams: Pt[][] = [];
	for (const row of rows('water')) {
		const tags = tagsOf(row);
		if (Number(row.level ?? 0) < 0 || (tags.tunnel && tags.tunnel !== 'no')) continue;
		const flows = ['river', 'stream', 'canal'].includes(String(row.class));
		if (isArea(row)) {
			const area = areaOf(row);
			if (tags.amenity !== 'fountain') heap.put(flows ? 'river' : 'pond', area);
			else if (tags.fountain === 'splash_pad') heap.put('basin', area);
			else {
				// A basin stands on the square: water inside a rim one can sit on.
				heap.put('pool', grow(area, -0.38));
				heap.put('rim', area);
			}
			continue;
		}
		streams.push(...linesOfRow(row.geometry));
		for (const line of linesOfRow(row.geometry))
			heap.put(
				'river',
				widen(line, Number(tags.width) || (RIVER_WIDTH[String(row.class)] ?? 3), 0.1)
			);
	}
	for (const row of rows('infrastructure'))
		if (row.class === 'weir')
			for (const line of linesOfRow(row.geometry)) heap.put('foam', widen(line, 5, 0.1));
	return streams;
}

function platforms(heap: Heap): void {
	for (const row of rows('infrastructure')) {
		if (row.class !== 'platform') continue;
		const tags = tagsOf(row);
		const under = Number(tags.level ?? tags.layer ?? row.level ?? 0) < 0;
		if (under || tags.tunnel === 'yes' || tags.indoor === 'yes' || tags.subway === 'yes') continue;
		if (tags.train === 'yes') continue;
		if (isArea(row)) heap.put('platform', areaOf(row));
		else for (const line of linesOfRow(row.geometry)) heap.put('platform', widen(line, 2.6, 0.05));
	}
}

const size = (paths: Paths) => paths.reduce((sum, p) => sum + area(p), 0);

/** Tracks in short stretches, each laid in what it runs through: street, lawn or square. */
function tracks(heap: Heap, ways: readonly Way[], squares: readonly Pt[][]): Shape[] {
	const roads = new Shelf(heap.of('road'));
	const lawns = new Shelf(heap.of('grass'));
	const strolls = ways.filter((w) => w.kind === 'pedestrian');
	const near = new Shelf(strolls.map((w) => shapeOf(widen(w.line, 9, 0.2))));
	const beds: Shape[] = [];
	for (const way of ways) {
		if (way.paved !== 'trambed') continue;
		const core = inCore(way.line);
		if (!core) {
			heap.put('trambed', widen(way.line, TRAM_BED, 0.12, false));
			continue;
		}
		const strip = widen(way.line, TRAM_BED, 0.03, false);
		const { box } = shapeOf(strip);
		const onRoad = roads.at(box);
		const open = onRoad.length ? combine('minus', strip, onRoad) : strip;
		const paved = open.length ? combine('and', open, near.at(box)) : [];
		const flush = paved.length && squares.length ? paved : [];
		const sunk = flush.length ? combine('minus', strip, flush) : strip;
		if (sunk.length) beds.push(shapeOf(sunk));
		const lawn = open.length ? combine('and', combine('minus', open, flush), lawns.at(box)) : [];
		// The lawn between two tracks brushes their beds; only one that fills the bed is a lawn track.
		const green = lawn.length > 0 && size(lawn) > size(strip) * 0.4;
		if (green) heap.put('tramgrass', lawn);
		heap.put('trambed', green ? combine('minus', sunk, lawn) : sunk);
		for (const side of [-1, 1]) {
			const head = widen(
				beside(way.line, side * (GAUGE + RAIL_HEAD) * 0.5),
				RAIL_HEAD,
				0.004,
				false
			);
			const gap = widen(beside(way.line, side * (GAUGE - GROOVE) * 0.5), GROOVE, 0.004, false);
			heap.put('steel', head);
			heap.put('groove', gap);
			if (!flush.length) continue;
			heap.put('steelflush', combine('and', head, flush));
			heap.put('grooveflush', combine('and', gap, flush));
		}
	}
	return beds;
}

const spot = ([x, z]: Pt) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
const family = (way: Way) => (drives(way) ? 'driven' : way.paved);

/** How many ways of the same paving touch each place. */
function endsOf(ways: readonly Way[]): Map<string, number> {
	const out = new Map<string, number>();
	for (const way of ways)
		for (const p of way.line) {
			const key = `${family(way)} ${spot(p)}`;
			out.set(key, (out.get(key) ?? 0) + 1);
		}
	return out;
}

/** A way's area. Where nothing of its kind follows it ends square, not in a half circle. */
function strip(way: Way, ends: Map<string, number>): Paths {
	const { line, spread } = way;
	const caps: Paths = [];
	for (const [end, next] of [
		[line[0]!, line[1]!],
		[line.at(-1)!, line.at(-2)!]
	] as const) {
		if ((ends.get(`${family(way)} ${spot(end)}`) ?? 0) > 1) continue;
		const long = Math.hypot(end[0] - next[0], end[1] - next[1]) || 1;
		const dir: Pt = [(end[0] - next[0]) / long, (end[1] - next[1]) / long];
		const reach = spread / 2 + 1;
		const middle: Pt = [end[0] + (dir[0] * reach) / 2, end[1] + (dir[1] * reach) / 2];
		caps.push(bar(middle, dir, reach, spread + 1));
	}
	const area = widen(line, spread, 0.05);
	return caps.length ? combine('minus', area, caps) : area;
}

const DRIVEN: Kind[] = ['road', 'lane'];
const SMALL: Kind[] = ['walk', 'plates', 'trail', 'yard'];
export function shapesOf({ ways }: Plan): Shapes {
	const heap = new Heap();
	const squares = land(heap);
	const streams = water(heap);
	platforms(heap);
	const ends = endsOf(ways);
	for (const way of ways) {
		if (way.paved === 'trambed') continue;
		const core = inCore(way.line);
		// Far out only what is seen from above is worth its triangles.
		if (!core && SMALL.includes(way.paved)) continue;
		heap.put(way.paved, core ? strip(way, ends) : widen(way.line, way.spread, 0.4));
	}
	const round = plotsRound(ways);
	for (const { kind, paths } of round.lots) heap.put(kind, paths);
	heap.put('trail', round.slopes);
	const joints = new Joints(ways);
	const corners = joints.corners().map(shapeOf);
	const beds = tracks(heap, ways, squares);
	const crossings = crossingsOf(ways);
	const marks = marksOf(ways, crossings, joints);
	for (const paths of [...marks.paint, ...tramLines(ways, joints)]) heap.put('paint', paths);
	for (const paths of marks.symbols) heap.put('symbol', paths);
	const lawns = new Shelf(heap.of('tramgrass'));
	for (const way of ways) {
		if (!inCore(way.line)) continue;
		if (way.paved === 'cycle') heap.put('redlane', widen(way.line, way.width, 0.05, false));
		if (way.kind !== 'footway' && way.kind !== 'path' && way.kind !== 'cycleway') continue;
		// People cross a lawn track on slabs laid between the rails.
		const lawn = lawns.at(shapeOf([toPath(way.line)]).box);
		if (lawn.length) heap.put('trackpad', combine('and', widen(way.line, 3.2, 0.05), lawn));
	}
	const low = new Shelf([
		...DRIVEN.flatMap(heap.of).filter((s) => nearCore(s)),
		...corners,
		...beds
	]);
	const trams = new Shelf(beds);
	return {
		of: heap.shelves(),
		low,
		trams,
		platforms: new Shelf(heap.of('platform')),
		squares,
		streams,
		crossings
	};
}
const nearCore = ({ box }: Shape) =>
	box.maxX > -1000 && box.minX < 1000 && box.maxZ > -1064 && box.minZ < 936;
