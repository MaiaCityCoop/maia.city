// Bakes the Kleinhesseloher See from the downloaded map into engine/lake/shore/map.json, which
// engine/lake/place.ts reads. Small enough to be part of the code, so whoever builds something at
// the lake can ask for the ground at once and never waits for a file. The shaders' picture of the
// ground goes into assets/lake.bin.
//
//   bun munich/bake/fetch.ts        once, downloads the map
//   bun munich/bake/lake/index.ts   bakes the lake
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type Box, inBox, type Pt } from '../../city/geo';
import { pack } from '../../city/pack';
import { boxPath, combine, toPath, toRing } from '../clip';
import { linesOfRow, pointOf, polygonsOf, type Row, rows } from '../source';
import { stepsOf } from '../../engine/lake/shore/steps';
import { bank } from './edge';
import { landAround } from './terrain';
import { plant } from './trees';

/** What can be walked, and the land whose trees one sees from there. */
export const NEAR: Box = { minX: 1216, minZ: -2880, maxX: 1920, maxZ: -2032 };
export const FAR: Box = { minX: 1024, minZ: -3040, maxX: 2144, maxZ: -1824 };

const cm = (v: number) => Math.round(v * 100) / 100;
const flat = (ring: readonly Pt[]) => ring.flatMap(([x, z]) => [cm(x), cm(z)]);
const open = (ring: Pt[]) => toRing(toPath(ring));
const touches = (line: readonly Pt[], box: Box) => line.some(([x, z]) => inBox(x, z, box));
const ringsOf = (row: Row) => polygonsOf(row.geometry).map((p) => p.map(open));
const tagsOf = (row: Row): Record<string, string> => {
	const tags = row.source_tags as [string, string][] | Record<string, string> | null;
	return Array.isArray(tags) ? Object.fromEntries(tags) : (tags ?? {});
};

const waters = rows('water');
const lake = waters.find(
	(r) => r.names?.primary === 'Kleinhesseloher See' && r.geometry.type === 'Polygon'
);
if (!lake) throw new Error('the map holds no Kleinhesseloher See');
const mapped = ringsOf(lake)[0]!;
const shore = bank(mapped[0]!, 1);
const isles = mapped.slice(1).map((ring, i) => bank(ring, i + 2));

/** Streams that run in and out, joined to the lake: one body of water with one bank. */
const streams = waters
	.filter((r) => r !== lake && r.geometry.type === 'Polygon' && Number(r.level ?? 0) >= 0)
	.flatMap((r) => ringsOf(r).map((p) => p[0]!))
	.filter((ring) => touches(ring, NEAR))
	.map((ring, i) => bank(ring, i + 9, 0.5));
const water = combine(
	'and',
	combine('minus', combine('union', [shore, ...streams].map(toPath)), isles.map(toPath)),
	[boxPath(NEAR)]
).map(toRing);

/** Metres wide where the map gives no width, by what the way is. */
const WIDE: Record<string, number> = {
	path: 3,
	footway: 2.6,
	cycleway: 2.2,
	bridleway: 2.4,
	steps: 2.4,
	residential: 6,
	service: 4,
	track: 3,
	trunk: 8,
	unknown: 3
};
const paths = rows('segment')
	.filter((r) => r.subtype === 'road')
	.flatMap((r) => {
		const line = linesOfRow(r.geometry)[0] ?? [];
		const kind = String(r.class ?? 'unknown');
		if (!touches(line, NEAR)) return [];
		const values = (list: unknown) => (list as { value: unknown }[] | null)?.map((v) => v.value);
		const surface = String(values(r.road_surface)?.[0] ?? 'unpaved');
		const levels = (r.level_rules as { value: number; between?: [number, number] }[] | null) ?? [];
		return [
			{
				kind,
				surface,
				width: Number(values(r.width_rules)?.[0] ?? WIDE[kind] ?? 3),
				name: r.names?.primary ?? '',
				levels: levels.map((l) => [l.value, ...(l.between ?? [0, 1])].map((v) => cm(v))),
				line: flat(line)
			}
		];
	});

const things = rows('infrastructure');
const points = (kind: string) =>
	things
		.filter((r) => r.class === kind)
		.map((r) => pointOf(r.geometry))
		.filter((p): p is Pt => !!p && inBox(p[0], p[1], NEAR));
const piers = things
	.filter((r) => r.class === 'pier')
	.map((r) => linesOfRow(r.geometry)[0] ?? [])
	.filter((l) => l.length && touches(l, NEAR));

const buildings = rows('building').flatMap((r) =>
	ringsOf(r)
		.filter((p) => touches(p[0]!, NEAR))
		.map((p) => ({
			name: r.names?.primary ?? '',
			kind: String(r.class ?? ''),
			height: typeof r.height === 'number' ? cm(r.height) : null,
			ring: flat(p[0]!)
		}))
);
const areas = (type: string, kinds: string[], box: Box) =>
	rows(type)
		.filter((r) => kinds.includes(String(r.class)))
		.flatMap((r) =>
			ringsOf(r).map((p) => ({
				name: r.names?.primary ?? '',
				kind: String(r.class),
				rings: combine('and', combine('union', p.map(toPath)), [boxPath(box)]).map(toRing),
				tags: tagsOf(r)
			}))
		)
		.filter((a) => a.rings.length);
const woods = areas('land', ['wood', 'forest'], FAR);
const scrub = areas('land', ['scrub'], FAR);
const meadows = areas('land_use', ['grass', 'meadow', 'playground', 'pitch'], NEAR);

const single = rows('land').flatMap((r) => {
	const p = r.class === 'tree' ? pointOf(r.geometry) : null;
	if (!p || !inBox(p[0], p[1], FAR)) return [];
	return [{ at: p, evergreen: tagsOf(r).leaf_type === 'needleleaved' }];
});

const shut = [
	...buildings.map((b) => ({ ring: b.ring, pad: 2.2 })),
	...waters
		.filter((r) => r.geometry.type === 'Polygon')
		.flatMap((r) => ringsOf(r).map((p) => ({ ring: flat(p[0]!), pad: 0.7 }))),
	// Their banks as they are drawn lie a little elsewhere than the map's.
	...streams.map((ring) => ({ ring: flat(ring), pad: 0.4 }))
];
const trees = plant({
	near: NEAR,
	single,
	woods: woods.map((w) => w.rings),
	scrub: scrub.map((w) => w.rings),
	isles,
	shore,
	paths: paths.map((p) => ({ line: p.line, width: p.width })),
	shut
});

const file = new URL('../../engine/lake/shore/map.json', import.meta.url).pathname;
const map = {
	from: 'Overture Maps 2026-12-16.0 (OpenStreetMap), heights Terrarium on AWS',
	mapped: mapped.map(flat),
	shore: stepsOf(flat(shore)),
	isles: isles.map((ring) => stepsOf(flat(ring))),
	water: water.map((ring) => stepsOf(flat(ring))),
	land: await landAround(NEAR, 16),
	paths,
	piers: piers.map(flat),
	benches: flat(points('bench')),
	lamps: flat(points('street_lamp')),
	bins: flat(points('waste_basket')),
	buildings,
	woods: woods.flatMap((w) => w.rings.map((ring) => stepsOf(flat(ring)))),
	meadows: meadows.map((m) => ({ name: m.name, kind: m.kind, rings: m.rings.map(flat) })),
	trees
};
writeFileSync(file, `${JSON.stringify(map)}\n`);
// place.ts reads the file just written, so what follows from it is drawn afterwards.
const { drawHeights, drawPlan } = await import('./plan');
const picture = gzipSync(pack({ plan: drawPlan(), high: drawHeights() }, {}), { level: 9 });
writeFileSync(new URL('../../assets/lake.bin', import.meta.url).pathname, picture);
const text = `${JSON.stringify(map)}\n`;
console.log(
	`lake: ${Math.round(text.length / 1024)} KB, shore ${shore.length} points, ${water.length} rings,`,
	`${trees.length / 6} trees, ${paths.length} ways, plan ${Math.round(picture.length / 1024)} KB`
);
