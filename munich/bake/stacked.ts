// Parts of one building on top of each other. The map draws a tower down to the ground through the
// podium it rises from, and counts storeys where a part begins, which ends up inside the roof below
// it. Here a podium leaves out the ground its tower stands on, and a part that begins inside a
// house begins on its roof, so no part stands in another one.
import type { Roof } from './roof';
import type { Shell } from './buildings';
import { boundsOf, combine, overlaps, type Paths } from './clip';
import { left, sizeOf, wideOf } from './apart';

const CELL = 24;
/** As much of a part has to stand on another one before it counts as standing on it. */
const MOST = 0.9;
/** Less than this, in metres on the average, is how exactly people draw maps. */
const HAND = 0.1;

/** Things by the squares their outlines touch. */
class Squares<T> {
	private readonly cells = new Map<string, T[]>();
	constructor(
		list: Iterable<T>,
		private readonly rings: (item: T) => Paths
	) {
		for (const item of list)
			for (const key of this.keys(item)) {
				const cell = this.cells.get(key);
				if (cell) cell.push(item);
				else this.cells.set(key, [item]);
			}
	}
	private keys(item: T): string[] {
		const b = boundsOf(this.rings(item));
		const out: string[] = [];
		for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++)
			for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++)
				out.push(`${i},${j}`);
		return out;
	}
	/** Whoever's box touches this one's, itself left out. */
	near(item: T): T[] {
		const box = boundsOf(this.rings(item));
		const all = new Set(this.keys(item).flatMap((key) => this.cells.get(key) ?? []));
		all.delete(item);
		return [...all].filter((o) => overlaps(box, boundsOf(this.rings(o))));
	}
}

/** So much higher, in metres, a block hides all that is inside it, whatever its roof. */
const HIGHER = 6;

/** What two shapes share, if it is more than how exactly people draw. */
function shared(a: Shell, b: Shell): Paths {
	const both = combine('and', a.rings, b.rings);
	return sizeOf(both) > 0.5 && wideOf(both) >= HAND ? both : [];
}

/** Whether `by` stands on the ground in the middle of `s`, passes through it on its way up, or
 * hides whatever of it lies inside. */
function rises(by: Shell, s: Shell): boolean {
	if (by.top <= s.top || by.bottom > s.bottom + 0.5 || by.top - s.bottom < 0.5) return false;
	const both = shared(by, s);
	if (!both.length) return false;
	const flat = by.row.roof_shape === 'flat';
	return flat || by.top > s.top + HIGHER || sizeOf(both) > by.size * MOST;
}

/** Whether `by` begins in the air inside `s` and hangs over its edge, so it cannot stand on it. */
function hangs(by: Shell, s: Shell): boolean {
	if (by.top <= s.top || by.bottom < s.bottom + 1 || by.bottom > s.top - 1) return false;
	const both = shared(by, s);
	return both.length > 0 && sizeOf(both) <= by.size * MOST;
}

/** The ground of some houses in one. */
const groundOf = (some: readonly Shell[]): Paths =>
	combine(
		'union',
		some.flatMap((by) => by.rings)
	);

/** A podium, or a slab in the air, without what the towers that rise through it hide; under one
 * that hangs over its edge it ends where that begins. */
export function hollowed(shells: readonly Shell[], kept: ReadonlySet<Shell>): Shell[] {
	const all = new Squares(shells, (s) => s.rings);
	return shells.flatMap((s) => {
		if (kept.has(s)) return [s];
		const near = all.near(s);
		const towers = near.filter((by) => rises(by, s));
		const over = near.filter((by) => !kept.has(by) && hangs(by, s));
		if (!towers.length && !over.length) return [s];
		const rest = left(s, combine('minus', s.rings, groundOf([...towers, ...over])));
		if (!over.length) return rest;
		const free = towers.length ? combine('minus', s.rings, groundOf(towers)) : s.rings;
		const top = Math.min(...over.map((by) => by.bottom));
		const row = { ...s.row, height: null, num_floors: null, roof_shape: 'flat' };
		const low = { ...s, id: `${s.id}/under`, row, top, guessed: false, part: true };
		return [...rest, ...left(low, combine('and', free, groundOf(over)))];
	});
}

/** Posts carry their own roof (bake/aloft.ts), each from its own ground up to it. */
export const POST = '/post';
export function propped(houses: Iterable<Standing>): void {
	const list = [...houses];
	const roofs = new Map(list.map((h) => [h.s.id, h]));
	for (const h of list) {
		const [id, post] = h.s.id.split(POST);
		const roof = post === undefined ? undefined : roofs.get(id!);
		if (roof) h.eaves = roof.ground + roof.s.bottom - h.ground - h.roof.top;
	}
}

type Standing = { s: Shell; ground: number; eaves: number; roof: Pick<Roof, 'top'> };

/** A part that begins inside a house begins on its walls instead, the lowest ones first. */
export function seated(houses: Iterable<Standing>, kept: ReadonlySet<Shell>): void {
	const list = [...houses];
	const all = new Squares(list, (h) => h.s.rings);
	const foot = (h: Standing) => h.ground + h.s.bottom;
	const raised = list.filter((h) => h.s.bottom > 0.5 && !kept.has(h.s));
	for (const h of raised.sort((a, b) => foot(a) - foot(b)))
		for (const o of all.near(h).sort((a, b) => a.ground + a.eaves - b.ground - b.eaves)) {
			// A flat roof ends at its edge, a pitched one goes on above its walls.
			const top = o.ground + o.eaves + (o.roof.top < 0.7 ? o.roof.top : 0);
			if (foot(o) > foot(h) + 0.5 || top <= foot(h) || top > h.ground + h.eaves - 1) continue;
			// Lifted by a hand it may lie on several; deep in a house it has to stand on that one.
			const share = top - foot(h) < 0.7 ? 0.05 : MOST;
			if (sizeOf(combine('and', h.s.rings, o.s.rings)) < h.s.size * share) continue;
			h.s.bottom = top - h.ground;
		}
}
