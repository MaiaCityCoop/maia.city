// Trees of parks and cemeteries. The map draws a tree only where somebody has counted it, and in most
// parks nobody has: there they grow here, a cemetery all over like the wood it is, a park along its
// rim and in groups, with its lawn open between them.
import type { Pt } from '../city/geo';
import { within } from '../city/outlines';
import { away, type Edge, Near } from './beside';
import { area, boundsOf, toPath } from './clip';
import { hash, polygonsOf, type Row, rows } from './source';

/** How trees stand in each kind of green: metres from one to the next, the share of places taken all
 * over, along the rim and within a group. */
type Habit = { apart: number; open: number; rim: number; group: number };
const HABITS: Record<string, Habit> = {
	cemetery: { apart: 10.5, open: 0.8, rim: 0.95, group: 0.9 },
	grave_yard: { apart: 10.5, open: 0.55, rim: 0.9, group: 0.85 },
	park: { apart: 9.5, open: 0.04, rim: 0.75, group: 0.8 },
	allotments: { apart: 9, open: 0.4, rim: 0.6, group: 0.5 }
};
/** Metres from the edge that are still rim, and across a group of trees. */
const [RIM, GROUP] = [11, 46];
/** Trees to a hectare from which on the map knows them, and no tree comes nearer to one of those. */
const [ENOUGH, CLEAR] = [22, 7];
/** Metres from a way's edge to a trunk: whoever walks there need not step aside. */
const VERGE = 1.4;
/** Hectares beyond which a park is a landscape: its woods are on the map, its meadows are open. */
const LARGE = 10;
/** Open on purpose. */
const BARE = new Set(['Königsplatz', 'Theresienwiese', 'Hofgarten']);

const nameOf = (r: Row) => String((r.names as { primary?: string } | null)?.primary ?? '');

function toEdge(ring: readonly Pt[], x: number, z: number): number {
	let best = Number.POSITIVE_INFINITY;
	for (let i = 0; i < ring.length; i++) {
		const [[ax, az], [bx, bz]] = [ring[i]!, ring[(i + 1) % ring.length]!];
		const [dx, dz] = [bx - ax, bz - az];
		const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1);
		best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
	}
	return best;
}

/** Whether a place lies in a group of trees: each square of the park has at most one, anywhere. */
function inGroup(id: string, x: number, z: number): boolean {
	const [i, j] = [Math.floor(x / GROUP), Math.floor(z / GROUP)];
	for (let di = -1; di <= 1; di++)
		for (let dj = -1; dj <= 1; dj++) {
			const cell = `${id} ${i + di} ${j + dj}`;
			if (hash(cell) > 0.55) continue;
			const at = [(i + di + hash(cell, 1)) * GROUP, (j + dj + hash(cell, 2)) * GROUP] as const;
			if (Math.hypot(x - at[0], z - at[1]) < GROUP * (0.16 + 0.14 * hash(cell, 3))) return true;
		}
	return false;
}

/** What is there already: trees, and ways with half their width. */
export type There = { known: Near<Pt>; ways: Near<Edge> };
/** The trees of one green, whose rings are its edge and its holes. */
export function grove(id: string, rings: readonly Pt[][], habit: Habit, there: There): Pt[] {
	const { known, ways } = there;
	const { apart, open, rim, group } = habit;
	const inside = (x: number, z: number) =>
		within(rings[0]!, x, z) && !rings.slice(1).some((r) => within(r, x, z));
	const b = boundsOf([toPath(rings[0]!)]);
	const out: Pt[] = [];
	let k = 0;
	for (let x = b.minX; x < b.maxX; x += apart)
		for (let z = b.minZ; z < b.maxZ; z += apart) {
			const [dx, dz, luck] = [hash(id, ++k), hash(id, ++k), hash(id, ++k)];
			const at: Pt = [x + (dx - 0.5) * apart * 0.6, z + (dz - 0.5) * apart * 0.6];
			if (!inside(...at)) continue;
			const near = Math.min(...rings.map((r) => toEdge(r, ...at)));
			if (near < 1.5 || luck > (near < RIM ? rim : inGroup(id, ...at) ? group : open)) continue;
			if (known.around(at).some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < CLEAR)) continue;
			if (ways.around(at).some((e) => Math.hypot(...away(e, at)) < e.half + VERGE)) continue;
			out.push(at);
		}
	return out;
}

/** What stands in the greens of the map where it knows of no trees; `trees` are those it knows. */
export function planted(trees: readonly Pt[], ways: Near<Edge>): Pt[] {
	const known = new Near<Pt>(CLEAR);
	for (const at of trees) known.add(at, at);
	const out: Pt[] = [];
	for (const row of rows('land_use')) {
		const habit = HABITS[String(row.class)];
		if (!habit || BARE.has(nameOf(row)) || !row.geometry.type.includes('Polygon')) continue;
		for (const rings of polygonsOf(row.geometry)) {
			const hectares = Math.abs(area(toPath(rings[0]!))) / 1e4;
			if (row.class === 'park' && hectares > LARGE) continue;
			const b = boundsOf([toPath(rings[0]!)]);
			const own = trees.filter(
				([x, z]) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && within(rings[0]!, x, z)
			);
			if (own.length / hectares > ENOUGH) continue;
			const more = grove(row.id, rings, habit, { known, ways });
			for (const at of more) known.add(at, at);
			out.push(...more);
		}
	}
	return out;
}
