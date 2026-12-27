// What kind of yard this is: chosen by its size, the age of the houses round it and where it lies.
// Pure numbers, the same in every visit.
import type { Pt } from '../../../city/geo';
import { CELL, type Region } from './region';
import type { Paving } from './skins';

/**
 * lane: narrow and old, bins and bicycles; work: a workshop, garages, scooters; green: benches,
 * sand, washing; cafe: tables under strings of light; office: slabs, tubs and stands.
 */
export type Sort = 'lane' | 'work' | 'green' | 'cafe' | 'office';
export type Mix = {
	sort: Sort;
	paving: Paving;
	/** What lies along the walls, and how wide that strip is. */
	edge: Paving;
	band: number;
	/** The way the paving runs, in radians. */
	turn: number;
	drain: Pt;
	/** How damp and dark it is, 0 to 1. */
	moss: number;
	seed: number;
	/** Share of young houses round it. */
	young: number;
};

/** A steady number in 0..1 for the n-th choice about a yard. */
export function pick(seed: number, n: number): number {
	const v = Math.sin((seed + 0.317) * 733.1 + n * 91.17) * 43758.5453;
	return v - Math.floor(v);
}
export const seedOf = ({ yard }: Region): number =>
	Math.abs(Math.sin(yard.at[0] * 12.9898 + yard.at[1] * 78.233) * 43758.5453) % 1;

/** Metres from the middle of the old town within which a larger yard may be a café. */
const OLD = 760;

function sortOf(r: Region, young: number, seed: number): Sort {
	const { area, room, at } = r.yard;
	const old = Math.hypot(at[0], at[1]) < OLD;
	if (old && area > 230 && room > 5.5 && room < 16 && pick(seed, 1) < 0.42) return 'cafe';
	if (young > 0.55 && room > 4) return 'office';
	if (room < 4.4) return 'lane';
	if (room >= 5.5 && pick(seed, 2) < (old ? 0.3 : 0.6)) return 'green';
	return 'work';
}

/** What lies on the floor: [middle, along the walls], the likelier ones more often. */
const PAVED: Record<Sort, readonly (readonly [Paving, Paving])[]> = {
	lane: [
		['setts', 'slabs'],
		['patched', 'setts'],
		['setts', 'setts'],
		['slabs', 'setts']
	],
	work: [
		['patched', 'setts'],
		['patched', 'patched'],
		['setts', 'patched'],
		['pavers', 'pavers']
	],
	green: [
		['gravel', 'slabs'],
		['setts', 'slabs'],
		['pavers', 'slabs'],
		['gravel', 'setts']
	],
	cafe: [
		['setts', 'slabs'],
		['gravel', 'setts'],
		['slabs', 'setts']
	],
	office: [
		['slabs', 'pavers'],
		['pavers', 'pavers'],
		['slabs', 'gravel']
	]
};

export function mixOf(r: Region): Mix {
	const seed = seedOf(r);
	let [length, modern] = [0, 0];
	let long = r.walls[0];
	for (const w of r.walls) {
		length += w.s.length;
		if (w.h.style === 'glass' || w.h.style === 'stone' || w.h.modern) modern += w.s.length;
		if (w.s.length > (long?.s.length ?? 0)) long = w;
	}
	const young = length ? modern / length : 0;
	const sort = sortOf(r, young, seed);
	const list = PAVED[sort];
	const [paving, edge] = list[Math.floor(pick(seed, 3) * list.length)]!;
	const high = r.houses.length
		? r.walls.reduce((n, w) => n + w.h.eaves, 0) / (r.walls.length || 1)
		: 9;
	// Deep between high walls the sun hardly ever comes down.
	const deep = Math.min(high / (2 * r.yard.room), 2) / 2;
	return {
		...{ sort, paving, edge, seed, young },
		band: edge === paving ? 0 : 0.9 + 0.7 * pick(seed, 4),
		turn: long ? Math.atan2(long.t[1], long.t[0]) : 0,
		drain: [(pick(seed, 5) - 0.5) * r.yard.room * 0.7, (pick(seed, 6) - 0.5) * r.yard.room * 0.7],
		moss: Math.min(0.25 + 0.6 * deep + 0.2 * pick(seed, 7) - 0.35 * young, 1)
	};
}
export const squares = (metres: number) => Math.round(metres / CELL);
