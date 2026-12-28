// Which trees stand in the city, before each is put beside houses and ways: those of the map one by
// one, its rows and its woods, and the trees of parks and cemeteries that nobody mapped.
import { inBox, WORLD, type Pt } from '../city/geo';
import { covered } from '../engine/giesing/plan';
import { type Edge, Near } from './beside';
import { boundsOf, type Path, toPath } from './clip';
import { planted } from './parks';
import { hash, linesOfRow, pointOf, polygonsOf, rows, type Row } from './source';
import { slice } from './streets';

type Tags = Record<string, string> | null;
export type Found = { at: Pt; tags: Tags; row: number | null };
export const tagsOf = (r: Row) => (r.source_tags ?? null) as Tags;

export function inPath(ring: Path, x: number, z: number): boolean {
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

export function filled(rings: Path[], id: string, step: number): Pt[] {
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

export function spaced(found: Found[], gap: number): Found[] {
	const near = new Near<Pt>(gap);
	return found.filter(({ at }) => {
		if (near.around(at).some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < gap)) return false;
		near.add(at, at);
		return true;
	});
}

/** Every tree the map knows of, `own` ones besides, and what stands in the parks it leaves empty. */
export function treesOfMap(
	own: readonly Pt[],
	ways: Near<Edge>
): { found: Found[]; mapped: number } {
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
	const bare = (at: Pt): Found => ({ at, tags: null, row: null });
	const known = spaced([...mapped, ...lined, ...woods, ...own.map(bare)], 2.5);
	const found = [
		...known,
		...planted(
			known.map(({ at }) => at),
			ways
		).map(bare)
	];
	const free = found.filter(({ at }) => inBox(at[0], at[1], WORLD) && !covered(at[0], at[1], 3));
	return { found: free, mapped: mapped.length };
}
