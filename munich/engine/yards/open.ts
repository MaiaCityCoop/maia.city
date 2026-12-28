// Opens the ways into the yards in the outlines themselves, as landmarks/passages.ts does with the
// city's gates: whoever asks them later, a walker, the people or a camera, can go through. What
// hangs over a way stays closed, so nobody flies through a house above its gateway.
import { bakedIn, hungOver, type Outline, type Ring } from '../../city/outlines';
import { cut, within } from '../landmarks/passages';
import { breach, edgesOf } from './breach';
import { type WayIn, waysIn } from './plan';

/** Metres a cut reaches beyond the wall's face, so that no sliver is left standing. */
const OVER = 0.12;

/** One line for a house and its courtyards: from the first corner to each of them and back. */
export function joined(ring: Ring, holes: readonly Ring[]): Ring {
	const first = ring[0]!;
	return [...ring, first, ...holes.flatMap((hole) => [...hole, hole[0]!, first])];
}

const done = new WeakSet<readonly Outline[]>();

/** Cuts all ways into the yards, one at a step; `whole` are houses whose place a model takes. */
export function* openYards(
	list: readonly Outline[],
	whole: ReadonlySet<number>
): Generator<void, void> {
	const arrays = bakedIn(list);
	if (!arrays || done.has(list)) return;
	done.add(list);
	const ways = waysIn(arrays);
	if (!ways.length) return;
	yield;
	const by = new Map(list.map((o) => [o.i, o]));
	for (const o of list) {
		if (!o.holes || whole.has(o.i)) continue;
		o.walls = edgesOf([o.ring, ...o.holes]);
		o.ring = joined(o.ring, o.holes);
		o.holes = undefined;
	}
	const hung = hungOver(list);
	for (const way of ways) {
		yield;
		for (const i of way.houses) {
			const o = by.get(i);
			if (!o || whole.has(i)) continue;
			const walls = breach(o.walls ?? edgesOf([o.ring]), way, OVER);
			o.walls = walls.left;
			const over = masonry(o, way);
			if (over.ring.length > 2) hung.push({ ...over, walls: walls.hung });
			o.ring = cut(o.ring, slot(way));
		}
	}
}

const slot = ({ from, to, dir, wide }: WayIn) => ({
	from: [from[0] - dir[0] * OVER, from[1] - dir[1] * OVER] as [number, number],
	to: [to[0] + dir[0] * OVER, to[1] + dir[1] * OVER] as [number, number],
	wide
});

/** The part of a house that stands over a way, as a body whose underside is the ceiling. */
const masonry = (o: Outline, way: WayIn): Outline => ({
	i: o.i,
	base: o.base,
	bottom: Math.max(Math.max(way.low, way.far) + way.high - o.base, 2.2),
	top: o.top,
	ring: within(way, o.ring)
});
