// Everything the map says about open water, as plain shapes in metres: the outline of all water
// with its gravel banks, the streams' middle lines, weirs, walls along the banks and the stone
// aprons that split the river in front of a bridge.
import type { Pt } from '../../city/geo';
import { combine, type Paths, toPath, toRing, widen } from '../clip';
import { linesOfRow, pointOf, polygonsOf, type Row, rows } from '../source';
import { PIPED } from './profile';

/** What is baked: whole 64 m tiles, a little more than the city's own map in the north, where the
 * Kleinhesseloher See runs over its edge. */
export const FRAME = { minX: -1472, minZ: -2944, cols: 4224, rows: 5376 } as const;
export const inFrame = ([x, z]: Pt, pad = 0): boolean =>
	x >= FRAME.minX - pad &&
	z >= FRAME.minZ - pad &&
	x < FRAME.minX + FRAME.cols + pad &&
	z < FRAME.minZ + FRAME.rows + pad;

export type Stream = { name: string; kind: string; width: number; line: Pt[] };
export type Shapes = {
	/** All that is cut out of the ground: water, its gravel and its stone aprons. */
	all: Pt[][];
	gravel: Pt[][];
	aprons: Pt[][];
	lakes: Pt[][];
	streams: Stream[];
	weirs: Pt[][];
	walls: Pt[][];
	/** Small holes in the outline: the piers of weirs and bridges, which rise straight up. */
	piers: Pt[][];
};

/** Metres a stream is wide where the map draws only its middle; the ground's plan says the same. */
const WIDTH: Record<string, number> = { river: 14, stream: 3.5, canal: 6, ditch: 1.5 };
const FLOWS = ['river', 'stream', 'canal'];
const NOT_NATURE = ['swimming_pool', 'basin', 'reservoir', 'spring', 'waterfall'];

export const tagsOf = (row: Row): Record<string, string> => {
	const tags = row.source_tags as [string, string][] | Record<string, string> | null;
	return Array.isArray(tags) ? Object.fromEntries(tags) : (tags ?? {});
};
const buried = (row: Row, tags: Record<string, string>) =>
	Number(row.level ?? 0) < 0 || (!!tags.tunnel && tags.tunnel !== 'no');
const isArea = (row: Row) => row.geometry.type.includes('Polygon');
const pathsOf = (row: Row): Paths =>
	combine(
		'union',
		polygonsOf(row.geometry).flatMap((p) => p.map(toPath))
	);

/** The parts of `areas` that touch the water. */
const touching = (areas: Paths[], water: Paths): Paths =>
	areas.filter((a) => combine('and', water, a).length > 0).flat();

/** Positive one way round, negative the other: holes run against their outline. */
const turned = (ring: readonly Pt[]) =>
	ring.reduce((sum, [x, z], i) => {
		const [nx, nz] = ring[(i + 1) % ring.length]!;
		return sum + (x * nz - nx * z) / 2;
	}, 0);
const area = (ring: readonly Pt[]) => Math.abs(turned(ring));

/** Square metres up to which a hole in the river is masonry; islands are larger. */
const PIER = 130;
export function piersIn(all: readonly Pt[][]): Pt[][] {
	const sizes = all.map(turned);
	const outer = Math.sign(sizes.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0));
	return all.filter((_, i) => Math.sign(sizes[i]!) !== outer && Math.abs(sizes[i]!) < PIER);
}

export function shapesOf(): Shapes {
	const water: Paths = [];
	const lakes: Paths = [];
	const streams: Stream[] = [];
	for (const row of rows('water')) {
		const tags = tagsOf(row);
		const kind = String(row.class);
		if (buried(row, tags) || NOT_NATURE.includes(kind)) continue;
		const flows = FLOWS.includes(kind);
		if (isArea(row)) {
			if (tags.amenity === 'fountain' || tags.water === 'fountain') continue;
			const paths = pathsOf(row);
			// The small round ones without a kind are fountains nobody has labelled.
			if (!flows && !row.names?.primary && area(toRing(paths[0] ?? [])) < 200) continue;
			water.push(...paths);
			if (!flows && tags.water !== 'fish_pass') lakes.push(...paths);
			continue;
		}
		for (const line of linesOfRow(row.geometry)) {
			if (!line.some((p) => inFrame(p))) continue;
			const width = Number(tags.width) || (WIDTH[kind] ?? 3);
			if (PIPED.includes(row.names?.primary ?? '')) continue;
			streams.push({ name: row.names?.primary ?? '', kind, width, line });
		}
	}
	const open = water.filter((p) => toRing(p).some((q) => inFrame(q)));
	const mapped = combine('union', open);
	// A middle line inside a mapped outline adds nothing; alone it is all there is to see.
	const thin = streams.flatMap(({ line, width }) => widen(line, Math.min(width, 6), 0.1));
	const wet = combine('union', [...mapped, ...lonely(thin, mapped)]);
	const near = combine('union', wet);
	const gravel = touching(areasOf('land', ['shingle', 'beach']), grown(near));
	const aprons = touching(areasOf('infrastructure', ['breakwater']), grown(near));
	const all = rings(closed(combine('union', [...wet, ...gravel, ...aprons])));
	return {
		all,
		piers: piersIn(all),
		gravel: rings(combine('union', gravel)),
		aprons: rings(combine('union', aprons)),
		lakes: rings(combine('union', lakes)),
		streams,
		weirs: weirs(),
		walls: linesOf('infrastructure', ['retaining_wall'])
	};
}

const rings = (paths: Paths): Pt[][] => paths.map(toRing).filter((r) => r.length > 2);
const lonely = (thin: Paths, mapped: Paths): Paths => combine('minus', thin, mapped);
const grown = (paths: Paths): Paths =>
	combine('union', [...paths, ...paths.flatMap((p) => widen([...toRing(p), toRing(p)[0]!], 3))]);

/** Hairlines between an outline and its gravel bank are closed; the map draws them apart. */
function closed(paths: Paths): Paths {
	const rim = (of: Paths, by: number) =>
		of.flatMap((p) => widen([...toRing(p), toRing(p)[0]!], by, 0.1));
	const fat = combine('union', [...paths, ...rim(paths, 0.8)]);
	return combine('minus', fat, rim(fat, 0.78));
}

const areasOf = (type: string, kinds: string[]): Paths[] =>
	rows(type)
		.filter((r) => kinds.includes(String(r.class)) && isArea(r))
		.map(pathsOf);
const linesOf = (type: string, kinds: string[]): Pt[][] =>
	rows(type)
		.filter((r) => kinds.includes(String(r.class)))
		.flatMap((r) => linesOfRow(r.geometry))
		.filter((l) => l.some((p) => inFrame(p)));

/** Weirs drawn as lines, and the drops the map only marks with a point, laid across the stream. */
function weirs(): Pt[][] {
	const out = linesOf('infrastructure', ['weir']);
	const points = [
		...rows('infrastructure').filter((r) => r.class === 'weir'),
		...rows('water').filter((r) => r.class === 'waterfall')
	];
	for (const row of points) {
		const at = pointOf(row.geometry);
		if (at) out.push(across(at));
		else if (row.class === 'waterfall') out.push(...linesOfRow(row.geometry));
	}
	return out.filter((l) => l.some((p) => inFrame(p)));
}

function across([x, z]: Pt): Pt[] {
	let best = Infinity;
	let way: Pt = [1, 0];
	for (const row of rows('water'))
		for (const line of linesOfRow(row.geometry))
			for (let i = 1; i < line.length; i++) {
				const [a, b] = [line[i - 1]!, line[i]!];
				const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				const t = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / long ** 2;
				const u = Math.min(Math.max(t, 0), 1);
				const off = Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[1] + (b[1] - a[1]) * u - z);
				if (off >= best) continue;
				best = off;
				way = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
			}
	return [
		[x + way[1] * 7, z - way[0] * 7],
		[x - way[1] * 7, z + way[0] * 7]
	];
}
