// What a stand is in numbers, and how its rows, gangways, stairs and mouths follow from them. `s`
// counts metres along the front line, `d` outwards from it, heights are over the grass.
import { at, type Edge, longOf, type Spot, stretch } from './edge';

export type Crowd = 'blue' | 'red' | 'neutral';
export type Block = {
	name: string;
	/** Metres along the front line. */
	from: number;
	to: number;
	crowd: Crowd;
	/** The study's number of people. */
	holds: number;
};
/** Stairs through the rows, `wide` metres, from row `low` up to row `high` (counted from 0). */
export type Aisle = { s: number; wide: number; low?: number; high?: number };
/** A level gangway between two rows: behind row `after`, `deep` metres. */
export type Cross = { after: number; deep: number };

export type Stand = {
	name: 'main' | 'long' | 'west' | 'east' | 'corner';
	sign: string;
	edge: Edge;
	/** Rows of seats, or steps to stand on. */
	kind: 'seat' | 'standing';
	rows: number;
	/** Metres from the front line to the front of the first row. */
	gap: number;
	/** Height of the first row's floor, then depth and height of every further step. */
	first: number;
	tread: number;
	rise: number;
	cross: readonly Cross[];
	aisles: readonly Aisle[];
	blocks: readonly Block[];
	/** Metres of a row for one person. */
	space: number;
	/** How deep the whole stand is: one number, or the outline as [s, depth]. */
	deep: number | readonly (readonly [number, number])[];
	/** Height of the parapet over the last row, and how thick it is. */
	back: { high: number; thick: number };
	/** The floor behind the last row, metres deep. */
	top: number;
	/** Where its two side walls stand, if not at both ends of the front line. */
	sides?: readonly [number, number];
	/** Openings of the back wall at the level of the street. */
	doors?: readonly { s: number; wide: number }[];
	/** Height of the walk along the front, and of the fence between it and the grass. */
	low: number;
	fence: number;
	/** Whether the walk along the front is open at its beginning and at its end. */
	open: readonly [boolean, boolean];
	/** Ways in: which blocks, through which gate, over which spots, and where they meet the rows. */
	entries: readonly Entry[];
	/** Mouths: stairs that come up under the rows to the gangway and cut the first rows behind it. */
	mouths?: readonly Mouth[];
	/** Fences between blocks, from the front line to the back: metres along the front. */
	screens?: readonly number[];
	/** Places nobody can take: mouths of stairs, a cabin, wheelchairs. Rows from `low` to `high`. */
	holes?: readonly { from: number; to: number; low: number; high: number; what: Hole }[];
};
export type Mouth = { s: number; wide: number; cut: number };
export type Entry = {
	blocks: readonly string[];
	gate: string;
	/** Spots after the gate: x, height, z. */
	via: readonly (readonly [number, number, number])[];
	/** Where one arrives, metres along and out of the front line; or through which mouth. */
	s: number;
	d: number;
	mouth?: number;
};
export type Hole = 'mouth' | 'passage' | 'cabin' | 'wheelchairs' | 'camera';

/** How deep the outline of a stand is at `s`. */
export function deepAt({ deep }: Stand, s: number): number {
	if (typeof deep === 'number') return deep;
	let i = 1;
	while (i < deep.length - 1 && deep[i]![0] < s) i++;
	const [a, b] = [deep[i - 1]!, deep[i]!];
	const u = Math.min(Math.max((s - a[0]) / (b[0] - a[0]), 0), 1);
	return a[1] + (b[1] - a[1]) * u;
}

/** Metres from the front line to the front of row `row` (from 0), gangways counted in. */
export function dOf(stand: Stand, row: number): number {
	let d = stand.gap + row * stand.tread;
	for (const c of stand.cross) if (row > c.after) d += c.deep;
	return d;
}
export const yOf = (stand: Stand, row: number): number => stand.first + row * stand.rise;

/** How many rows there are at `s`: a curve has more of them in its middle. */
export function rowsAt(stand: Stand, s: number): number {
	const room = deepAt(stand, s) - stand.top + 1e-6;
	let n = stand.rows;
	while (n > 0 && dOf(stand, n - 1) + stand.tread > room) n--;
	return n;
}

/** The front of the last row's back: where the rows end at `s`. */
export const endAt = (stand: Stand, s: number): number =>
	dOf(stand, rowsAt(stand, s) - 1) + stand.tread;

/** Which stairs a spot of a row lies on, or -1. */
export function aisleAt(stand: Stand, s: number, d: number, row: number, near = 0): number {
	for (let i = 0; i < stand.aisles.length; i++) {
		const { s: mid, wide, low = 0, high = stand.rows } = stand.aisles[i]!;
		if (row < low || row > high) continue;
		if (Math.abs(s - mid) * stretch(stand.edge, mid, d) < wide / 2 + near) return i;
	}
	return -1;
}

/** Whether a place lies in a mouth, a cabin or another hole of the rows. */
export function holeAt(stand: Stand, s: number, row: number): Hole | null {
	const last = stand.cross[0]?.after ?? 0;
	if (row > last && mouthAt(stand, s, dOf(stand, row), 0.25, row - last)) return 'mouth';
	const inside = stand.holes?.find((h) => s > h.from && s < h.to && row >= h.low && row <= h.high);
	return inside?.what ?? null;
}

/** The mouth over whose stairs a spot lies, `near` metres added; with `row` only where it is open. */
export const mouthAt = (stand: Stand, s: number, d: number, near = 0, row = 0): Mouth | undefined =>
	stand.mouths?.find(
		(m) => Math.abs(s - m.s) * stretch(stand.edge, m.s, d) < m.wide / 2 + near && row <= m.cut
	);

/** Where the stairs of a mouth meet the gangway, and the height of the floor there. */
export function mouthTop(stand: Stand): { d: number; y: number } {
	const { after } = stand.cross[0]!;
	return { d: dOf(stand, after + 1) - 0.4, y: yOf(stand, after) };
}
/** Steps of the stairs under the rows: from the street behind the stand up to the gangway. */
export const MOUTH = { step: 0.17, tread: 0.29, door: 2.4 } as const;
/** The floor of the stairs of a mouth, `d` metres out of the front line. */
export function mouthFloor(stand: Stand, d: number): number {
	const { d: top, y } = mouthTop(stand);
	const n = Math.round(y / MOUTH.step);
	const down = Math.floor((d - top) / MOUTH.tread);
	return Math.max(y - (y / n) * Math.max(down + 1, 0), 0);
}

export const blockAt = (stand: Stand, s: number): Block =>
	stand.blocks.find((b) => s < b.to) ?? stand.blocks[stand.blocks.length - 1]!;

/** A spot of a stand with its height: `s` along the front, `d` out of it. */
export function spotOf(stand: Stand, s: number, d: number, y: number): Spot & { y: number } {
	return { ...at(stand.edge, s, d), y };
}
export const length = (stand: Stand): number => longOf(stand.edge);
