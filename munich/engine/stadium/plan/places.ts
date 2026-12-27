// Every place where a spectator sits or stands, from the number of its stand, row and place: rows
// from 0 at the front, places from 0 at the beginning of the front line. Stairs, gangways and the
// strips along the fences stay free. `y` is the floor under the feet.
import { at, run, sOf } from './edge';
import {
	aisleAt,
	blockAt,
	type Crowd,
	dOf,
	endAt,
	holeAt,
	length,
	rowsAt,
	type Stand,
	yOf
} from './rows';
import { STANDS } from './stands';

export type Place = {
	x: number;
	y: number;
	z: number;
	/** Heading in the stadium's frame: straight at the pitch. */
	face: number;
	kind: 'seat' | 'standing';
	crowd: Crowd;
	stand: Stand['name'];
	block: string;
	row: number;
	n: number;
};

/** Heights of a seat over its floor, and of the eyes of whoever sits or stands. */
export const SEAT = { high: 0.43, wide: 0.44, deep: 0.4, back: 0.33 } as const;
export const EYES = { seat: 1.2, standing: 1.62 } as const;
/** How far from the front edge of its row a person is: a seat stands at the back of it. */
export const BACK = { seat: 0.52, standing: 0.17 } as const;
/** Metres kept free beside a fence between two blocks. */
const CLEAR = 0.35;
/** And from the middle of a seat to the stairs, and to the side of the stand. */
const SIDE = 0.2;

export const standOf = (name: Stand['name']): Stand => STANDS.find((s) => s.name === name)!;

const lineOf = (stand: Stand, row: number): number => dOf(stand, row) + BACK[stand.kind];

/** Places of a row, those under the stairs counted: `place` answers null for them. */
export const placesIn = (stand: Stand, row: number): number =>
	Math.floor((run(stand.edge, length(stand), lineOf(stand, row)) - 2 * SIDE) / stand.space);

/** A place as the steps give it, before anybody counts how many may come. */
function raw(stand: Stand, row: number, n: number): Place | null {
	if (row < 0 || row >= stand.rows || n < 0) return null;
	const d = lineOf(stand, row);
	const s = sOf(stand.edge, SIDE + (n + 0.5) * stand.space, d);
	if (s > length(stand) || row >= rowsAt(stand, s)) return null;
	if (aisleAt(stand, s, d, row, SIDE) >= 0) return null;
	if (holeAt(stand, s, row) || stand.screens?.some((f) => Math.abs(s - f) < CLEAR)) return null;
	const { x, z, face } = at(stand.edge, s, d);
	const { crowd, name: block } = blockAt(stand, s);
	const { kind, name } = stand;
	return { x, y: yOf(stand, row), z, face, kind, crowd, stand: name, block, row, n };
}

/** A number from 0 to 1 that always belongs to the same place. */
export function lot({ stand, row, n }: Pick<Place, 'stand' | 'row' | 'n'>, salt = 0): number {
	let h = (row * 73856093) ^ (n * 19349663) ^ (stand.charCodeAt(0) * 83492791) ^ (salt * 2654435);
	h = Math.imul(h ^ (h >>> 15), 2246822519);
	h = Math.imul(h ^ (h >>> 13), 3266489917);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const shares = new Map<string, number>();
/** How much of a block may be filled: the city admits fewer than the steps would take. */
function share(stand: Stand, block: string): number {
	if (!shares.size)
		for (const s of STANDS) {
			const sum = new Map<string, number>();
			for (let row = 0; row < s.rows; row++)
				for (let n = 0, m = placesIn(s, row); n < m; n++) {
					const b = raw(s, row, n)?.block;
					if (b) sum.set(b, (sum.get(b) ?? 0) + 1);
				}
			for (const b of s.blocks) shares.set(s.name + b.name, b.holds / (sum.get(b.name) ?? 1));
		}
	return shares.get(stand.name + block)!;
}

/** The place `n` of a row; null under stairs and fences, and where more would be too many. */
export function place(stand: Stand, row: number, n: number): Place | null {
	const p = raw(stand, row, n);
	if (!p || (p.kind === 'standing' && lot(p) >= share(stand, p.block))) return null;
	return p;
}

let all: Place[] | null = null;
/** Everybody's place, stand by stand and row by row; built once, on the first question. */
export function everyPlace(): readonly Place[] {
	if (all) return all;
	all = [];
	for (const stand of STANDS)
		for (let row = 0; row < stand.rows; row++)
			for (let n = 0, m = placesIn(stand, row); n < m; n++) {
				const p = place(stand, row, n);
				if (p) all.push(p);
			}
	return all;
}

/** Whether a place is taken when `full` (0 to 1) of them are: the same people on the same day. */
export const taken = (p: Place, full: number, day = 0): boolean => lot(p, day + 1) < full;

/** Back from a spot to the nearest place of a stand, for whoever wants to sit down there. */
export function nearestPlace(x: number, z: number, reach = 1.2): Place | null {
	let best: Place | null = null;
	let least = reach;
	for (const p of everyPlace()) {
		const far = Math.hypot(p.x - x, p.z - z);
		if (far < least) [least, best] = [far, p];
	}
	return best;
}

/** The height at which the rows of a stand end at `s`, and how far out that is. */
export const crest = (stand: Stand, s: number): { d: number; y: number } => ({
	d: endAt(stand, s),
	y: yOf(stand, rowsAt(stand, s) - 1)
});

/** Places for wheelchairs on the walk in front of a stand: 15 before L, 15 before O, 5 before A. */
export const WHEELCHAIRS = [
	{ stand: 'long', from: 2, to: 27, many: 15 },
	{ stand: 'long', from: 83, to: 107, many: 15 },
	{ stand: 'main', from: 2, to: 9, many: 5 }
] as const;
export const wheelchairs = (): { x: number; y: number; z: number; face: number }[] =>
	WHEELCHAIRS.flatMap(({ stand: name, from, to, many }) => {
		const stand = standOf(name);
		const out = [];
		for (let s = from; out.length < many && s < to; s += 1.35)
			if (aisleAt(stand, s, 1.05, 0, 0.5) < 0)
				out.push({ ...at(stand.edge, s, 1.05), y: stand.low });
		return out;
	});
