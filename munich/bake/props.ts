// Everything that stands on the ground at one mapped point: trees first of all, then the street's
// furniture. Rows of trees and woods are filled in at natural distances.
import { CORE, inBox, WORLD, type Pt } from '../city/geo';
import { PROPS, type Prop } from '../city/layers';
import type { Arrays } from '../city/pack';
import { boundsOf, toPath, type Path } from './clip';
import { hash, linesOfRow, pointOf, polygonsOf, rows } from './source';
import { slice } from './streets';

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

function inWood(rings: Path[], id: string): Pt[] {
	const b = boundsOf(rings);
	const out: Pt[] = [];
	let k = 0;
	for (let x = b.minX; x < b.maxX; x += 8.5)
		for (let z = b.minZ; z < b.maxZ; z += 8.5) {
			const px = x + (hash(id, ++k) - 0.5) * 6;
			const pz = z + (hash(id, ++k) - 0.5) * 6;
			if (inPath(rings[0]!, px, pz) && !rings.slice(1).some((h) => inPath(h, px, pz)))
				out.push([px, pz]);
		}
	return out;
}

/** Drops a point closer than `gap` to one already kept: mapped trees win over filled-in ones. */
function spaced(points: Pt[], gap: number): Pt[] {
	const seen = new Map<string, Pt[]>();
	return points.filter(([x, z]) => {
		const i = Math.floor(x / gap);
		const j = Math.floor(z / gap);
		for (let a = i - 1; a <= i + 1; a++)
			for (let b = j - 1; b <= j + 1; b++)
				if (seen.get(`${a},${b}`)?.some((p) => Math.hypot(p[0] - x, p[1] - z) < gap)) return false;
		seen.set(`${i},${j}`, [...(seen.get(`${i},${j}`) ?? []), [x, z]]);
		return true;
	});
}

export function bakeProps(): { arrays: Arrays; meta: object } {
	const land = rows('land');
	const mapped = land.filter((r) => r.class === 'tree').flatMap((r) => pointOf(r.geometry) ?? []);
	const mappedTrees: Pt[] = [];
	for (let i = 0; i < mapped.length; i += 2)
		mappedTrees.push([mapped[i] as number, mapped[i + 1] as number]);
	const lined = land
		.filter((r) => r.class === 'tree_row')
		.flatMap((r) => linesOfRow(r.geometry).flatMap(alongRow));
	const woods = land
		.filter((r) => r.subtype === 'forest' && r.geometry.type.includes('Polygon'))
		.flatMap((r) => polygonsOf(r.geometry).flatMap((p) => inWood(p.map(toPath), r.id)));
	const trees = spaced([...mappedTrees, ...lined, ...woods], 2.5).filter(([x, z]) =>
		inBox(x, z, WORLD)
	);
	const out: number[] = [];
	const push = (kind: Prop, [x, z]: Pt) =>
		out.push(PROPS.indexOf(kind), Math.round(x * 100), Math.round(z * 100));
	for (const p of trees) push('tree', p);
	const counts: Partial<Record<Prop, number>> = { tree: trees.length };
	for (const r of rows('infrastructure')) {
		const kind = CLASS[String(r.class)];
		const p = kind ? pointOf(r.geometry) : null;
		if (!kind || !p || !inBox(p[0], p[1], CORE)) continue;
		push(kind, p);
		counts[kind] = (counts[kind] ?? 0) + 1;
	}
	return { arrays: { at: new Int32Array(out) }, meta: { counts, mappedTrees: mappedTrees.length } };
}
