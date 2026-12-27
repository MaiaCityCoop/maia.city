// No house stands in another one. The map draws some buildings twice, once by hand and once by a
// machine, and parts of one building over each other; drawn like that, two roofs grow through one
// another and walls stand in rooms. Here the higher house keeps its ground and the lower one gives
// way: it ends at the higher one's wall, or goes when hardly anything of it is left.
import type { Outline } from '../city/outlines';
import { grow } from '../engine/ground/plan/shapes';
import { atLake, replaced } from '../engine/landmarks/replaced';
import { bodiesHere } from '../engine/places/replaced';
import { replacedHere } from '../engine/riverside/replaced';
import type { Shell } from './buildings';
import {
	area,
	boundsOf,
	combine,
	MM,
	overlaps,
	type Path,
	type Paths,
	solids,
	toRing
} from './clip';
import { builtOn } from './modelled';

/** Less than this, in metres on the average, is how exactly people draw maps. */
const HAND = 0.1;
const CELL = 24;

export const sizeOf = (paths: Paths) => Math.abs(paths.reduce((sum, p) => sum + area(p), 0));
/** How wide a shape is on the average: twice its area by its rim. */
export function wideOf(paths: Paths): number {
	let rim = 0;
	for (const path of paths)
		path.forEach((p, i) => {
			const q = path[(i + 1) % path.length]!;
			rim += Math.hypot(p.X - q.X, p.Y - q.Y) / MM;
		});
	return (2 * sizeOf(paths)) / (rim || 1);
}

/** A ring without the thorns a cut leaves: corners from which it runs straight back. */
function smooth(path: Path): Path {
	let ring = path;
	for (let turn = 0; turn < 4; turn++) {
		const kept = ring.filter((p, i) => {
			const [a, b] = [ring.at(i - 1)!, ring[(i + 1) % ring.length]!];
			const [ux, uy, vx, vy] = [a.X - p.X, a.Y - p.Y, b.X - p.X, b.Y - p.Y];
			const [u, v] = [Math.hypot(ux, uy), Math.hypot(vx, vy)];
			// Two corners a finger apart are one.
			if (v < 30) return false;
			return !(ux * vx + uy * vy > 0 && Math.abs(ux * vy - uy * vx) < 0.05 * u * v);
		});
		if (kept.length === ring.length || kept.length < 3) break;
		ring = kept;
	}
	return ring;
}

/** What is left of a house as houses of their own, the largest first; it keeps the name. */
export function left(s: Shell, rest: Paths, least = 6, wide = 0.8): Shell[] {
	return solids(rest)
		.map((rings) => rings.map(smooth).filter((r) => r.length > 2 && Math.abs(area(r)) > 0.5))
		.filter((rings) => rings.length && sizeOf(rings) > least && wideOf(rings) > wide)
		.sort((a, b) => sizeOf(b) - sizeOf(a))
		.map((rings, i) => {
			const b = boundsOf(rings);
			return {
				...s,
				id: i ? `${s.id}/${i}` : s.id,
				rings: rings.map((r, k) => (area(r) > 0 === (k === 0) ? r : [...r].reverse())),
				centre: [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2],
				size: sizeOf(rings)
			};
		});
}

/** A lower house after a higher one has taken its ground, or as it was when they do not meet. */
function giveWay(s: Shell, by: Shell): Shell[] {
	if (s.top - by.bottom < 0.5 || by.top - s.bottom < 0.5) return [s];
	if (!overlaps(boundsOf(s.rings), boundsOf(by.rings))) return [s];
	const both = combine('and', s.rings, by.rings);
	const size = sizeOf(both);
	if (size < 0.5 || wideOf(both) < HAND) return [s];
	if (by.bottom > s.bottom + 0.5) {
		// It hangs over the lower one, which then ends under it.
		if (size > s.size * 0.6 && by.bottom - s.bottom > 2.2) return [{ ...s, top: by.bottom }];
		return [s];
	}
	// A tower rises out of its podium: as it should be.
	if (size > by.size * 0.95 && by.top > s.top + 1 && size < s.size * 0.7) return [s];
	return left(s, combine('minus', s.rings, by.rings));
}

/** Several parts may hang over one lower one: where they cover most of it, it ends under them. */
function under(s: Shell, near: Iterable<Shell>): Shell {
	const box = boundsOf(s.rings);
	const over = [...near].filter(
		(by) =>
			by.bottom - s.bottom > 2.2 && s.top - by.bottom > 0.5 && overlaps(box, boundsOf(by.rings))
	);
	if (over.length < 2) return s;
	const roof = combine(
		'union',
		over.flatMap((by) => by.rings)
	);
	const top = Math.min(...over.map((by) => by.bottom));
	// Whoever stands higher up on it, and not on them, still needs it as high as it is.
	const carries = [...near].some(
		(by) =>
			by.bottom > top + 0.5 &&
			sizeOf(combine('minus', combine('and', s.rings, by.rings), roof)) > 0.5
	);
	return !carries && sizeOf(combine('and', s.rings, roof)) > s.size * 0.6 ? { ...s, top } : s;
}

/** The bodies a model stands in for. The city finds them by their size, so nothing may cut them. */
export function modelled(shells: readonly Shell[]): Set<Shell> {
	const list = shells.map(
		({ rings, bottom, top }, i): Outline => ({ i, base: 0, bottom, top, ring: toRing(rings[0]!) })
	);
	const found = [replaced, atLake, replacedHere, bodiesHere].flatMap((ask) => [...ask(list)]);
	return new Set(found.map((i) => shells[i]!));
}

export function apart(shells: Shell[], kept: ReadonlySet<Shell> = new Set()): Shell[] {
	const cells = new Map<string, Shell[]>();
	const span = (s: Shell): string[] => {
		const b = boundsOf(s.rings);
		const out: string[] = [];
		for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++)
			for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++)
				out.push(`${i},${j}`);
		return out;
	};
	const stands = new Map<Shell, Shell[]>();
	for (const s of [...shells].sort((a, b) => b.top - a.top || b.size - a.size)) {
		const keys = span(s);
		const near = new Set(keys.flatMap((key) => cells.get(key) ?? []));
		let rest = [kept.has(s) ? s : under(s, near)];
		if (!kept.has(s)) for (const by of near) rest = rest.flatMap((k) => giveWay(k, by));
		stands.set(s, rest);
		for (const k of rest)
			for (const key of keys) {
				const cell = cells.get(key);
				if (cell) cell.push(k);
				else cells.set(key, [k]);
			}
	}
	return shells.flatMap((s) => stands.get(s)!);
}

/**
 * Often only a tower or one wing of a building is drawn as a part of it. The rest of its outline is
 * a house too, as high as the building is said to be, unless that is only the height of the tower.
 * Where a model stands for the parts, only what it is built on is kept: ground nobody walks on.
 */
export function restOf(whole: readonly Shell[], parts: readonly Shell[]): Shell[] {
	const models = modelled(parts);
	const own = new Map<string, Shell[]>();
	for (const p of parts) own.set(p.dice, [...(own.get(p.dice) ?? []), p]);
	return whole.flatMap((s) => {
		const id = String(s.row.id);
		const mine = own.get(id) ?? [];
		const low = mine.filter((p) => p.bottom < 2.5).flatMap((p) => p.rings);
		const rest = low.length ? combine('minus', s.rings, combine('union', low)) : s.rings;
		const tower = mine.some((p) => !p.guessed && Math.abs(p.top - s.top) < 1);
		const guessed = s.guessed || (tower && typeof s.row.num_floors !== 'number');
		const over = left({ ...s, dice: id, part: true, bottom: 0, guessed }, rest, 20, 1.5);
		if (!mine.some((p) => models.has(p))) return over;
		const covered = modelled(over);
		return over.filter((o) => covered.has(o) && builtOn(toRing(o.rings[0]!)) > 0.8);
	});
}

/** Whether a body is there for another one to stand on, or to hold on to at its side. */
const carries = (o: Shell, s: Shell): boolean =>
	o !== s &&
	o.top > s.bottom - 0.7 &&
	o.bottom < s.bottom + 0.3 &&
	overlaps(boundsOf(o.rings), boundsOf(grow(s.rings, 0.35))) &&
	sizeOf(combine('and', o.rings, grow(s.rings, 0.35))) > 0.05;

/**
 * Of some buildings the map draws the ground floor all round, but the storeys over it for one wing
 * alone. What stands on the roofs of the other wings then hangs in the air, and so tells how high
 * they are: the storeys under it are added, made like those that are drawn.
 */
export function storeysUnder(whole: readonly Shell[], parts: readonly Shell[]): Shell[] {
	return whole.flatMap((s) => {
		const id = String(s.row.id);
		const mine = parts.filter((p) => p.dice === id);
		const aloft = mine.filter((p) => p.bottom > 2.5 && !mine.some((o) => carries(o, p)));
		const top = Math.min(...aloft.map((p) => p.bottom));
		const floor = mine.filter(
			(o) =>
				o.top < top - 2.2 &&
				aloft.some((p) => sizeOf(combine('and', o.rings, p.rings)) > p.size * 0.6)
		);
		if (!floor.length) return [];
		const bottom = Math.max(...floor.map((o) => o.top));
		const there = mine.filter((o) => o.top > bottom + 0.5 && o.bottom < top - 0.5);
		const like = there.find((o) => Math.abs(o.top - top) < 1 && o.bottom > 0) ?? s;
		const rest = combine(
			'minus',
			combine(
				'and',
				s.rings,
				floor.flatMap((o) => o.rings)
			),
			there.flatMap((o) => o.rings)
		);
		const body = {
			...like,
			id: `${s.id}/up`,
			dice: id,
			part: true,
			bottom,
			top,
			guessed: false
		};
		return left(body, rest, 20, 1.5);
	});
}

/**
 * Metres to the eaves from the lowest corner. On a steep bank a house would drown in the slope that
 * way: there it is as high as the map says over the ground behind it, and at least as high there as
 * the bank is.
 */
export const onBank = (eaves: number, rise: number): number =>
	rise > 2.8 && rise > eaves * 0.48 ? rise + Math.max(eaves, rise + 0.4) : eaves;

/** A part above the ground is measured from the same ground as the part that carries it. */
export function settle(houses: Iterable<{ s: Shell; ground: number }>): void {
	const feet = new Map<string, { s: Shell; ground: number }[]>();
	const raised: { s: Shell; ground: number }[] = [];
	for (const h of houses) {
		if (h.s.bottom > 0) raised.push(h);
		else feet.set(h.s.dice, [...(feet.get(h.s.dice) ?? []), h]);
	}
	for (const h of raised) {
		const box = boundsOf(h.s.rings);
		const under = (feet.get(h.s.dice) ?? []).filter((o) => overlaps(boundsOf(o.s.rings), box));
		h.ground = Math.min(h.ground, ...under.map((o) => o.ground));
	}
}
