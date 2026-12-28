// What lies and grows on a shore, and where: rubble on the backs of stone in the river, cobbles on
// the gravel, stones, roots and long grass at the foot of a grown bank. Too much to bake, so it is
// rolled anew around the eye, and every square metre always rolls the same.
import type { Cells } from './cells';
import { type LayerName, type PropKind, TILE } from './file';
import { unrest, wornAt } from './shore';

export type Kind = PropKind | 'cobble' | 'crumb' | 'tuft' | 'root';
export type Thing = {
	kind: Kind;
	x: number;
	y: number;
	z: number;
	size: number;
	/** 0 to 1, the thing's own number: how it is turned and how pale it is. */
	roll: number;
	/** The way the ground falls here, radians from east to south; only for what grows on a slope. */
	down: number;
	/** Height of the water beside it: up to there it is dark and wet. */
	wet: number;
	/** It has lain at the foot of a grown bank for years: earth and moss are on it. */
	mossy?: boolean;
};

/** A steady number between 0 and 1 for a cell of one metre. */
export function chance(c: number, r: number, salt: number): number {
	let h = Math.imul(c, 374761393) ^ Math.imul(r, 668265263) ^ Math.imul(salt, 1274126177);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Metres from the eye up to which each kind is laid, and the most of it at one time. A stone has
 * more sides than a cobble and a cobble more than a crumb: they are worth them close by only. */
export const REACH: Record<Kind, readonly [metres: number, most: number]> = {
	stone: [17, 700],
	cobble: [170, 2900],
	crumb: [170, 5000],
	drift: [240, 60],
	willow: [420, 200],
	tuft: [40, 3600],
	root: [60, 26]
};

/** Loose stones are told apart from the gravel's own picture only up to here. */
const GRAVEL = 34;

/** What the shore is rolled from: any water, and cell by cell what it was built from. */
type Layer = { at(i: number): number | undefined };
export type Strewn = Cells & {
	readonly fields: Pick<Record<LayerName, Layer>, 'stony' | 'bank' | 'swing' | 'edge' | 'bed'>;
};
type Say = (thing: Thing) => void;
/** A square metre: column, row, metres from the eye, and its bed and distance from the outline. */
type Cell = { c: number; r: number; far: number; bed: number; edge: number };

/** Metres up to which more than the outline of a stone shows. */
const SEEN = 34;
export const stoneOf = (size: number, far: number): Kind => {
	if (far > SEEN && size < 0.5) return 'crumb';
	return size > 0.27 && far < REACH.stone[0] ? 'stone' : 'cobble';
};

/** Loose rubble: large blocks as far as one can tell them apart, the small ones close by. */
function rubble(sheet: Strewn, cell: Cell, say: Say): void {
	if (cell.bed < -0.35) return;
	// Now and then a flood has left a tree on the back of it.
	const trunk = chance(cell.c, cell.r, 9);
	if (cell.bed > 0.55 && trunk < 0.009)
		put(sheet, cell, 'drift', 0.5, 0.5, 1.4 + 230 * trunk, trunk * 111, say);
	for (let k = 0; k < (cell.far < 20 ? 5 : cell.far < 44 ? 3 : cell.far < 90 ? 2 : 1); k++) {
		const [a, b, roll] = [0, 1, 2].map((s) => chance(cell.c, cell.r, 10 + k * 3 + s)) as [
			number,
			number,
			number
		];
		// One large stone to a square metre, and between them what is left of others.
		const size = k ? 0.14 + 0.2 * roll : 0.24 + 0.4 * roll ** 2.5;
		put(sheet, cell, stoneOf(size, cell.far), a, b, size, roll, say);
	}
}

/** Gravel: stones of every size, few large and many small, more of them where the water sorts. */
function gravel(sheet: Strewn, cell: Cell, say: Say): void {
	const { bed } = cell;
	if (bed < -0.22 || bed > 1.2) return;
	const many = 0.35 + 0.65 * Math.max(unrest(cell.c, cell.r, 7, 21), 0) + (bed < 0.15 ? 0.5 : 0);
	for (let k = 0; k < (cell.far < 16 ? 4 : cell.far < 34 ? 2 : 1); k++) {
		const [a, b, roll] = [0, 1, 2].map((s) => chance(cell.c, cell.r, 40 + k * 3 + s)) as [
			number,
			number,
			number
		];
		if (b > many) continue;
		const size = 0.07 + 0.42 * roll ** 6;
		if (cell.far > 26 && size < 0.12) continue;
		put(sheet, cell, stoneOf(size, cell.far), a, (b / many) % 1, size, roll, say);
	}
}

/** A grown bank: grass over the edge, stones and roots at the foot. */
function grown(sheet: Strewn, cell: Cell, steep: boolean, say: Say): void {
	const { bed, edge } = cell;
	const [a, b, roll] = [60, 61, 62].map((s) => chance(cell.c, cell.r, s)) as [
		number,
		number,
		number
	];
	// The foot of a steep bank is narrower than a cell: several throws, and those that hit it lie.
	if (edge > 0 && bed > -1 && bed < 1.4)
		for (let k = 0; k < (cell.far < 22 ? 7 : 3); k++) {
			const [u, v, own] = [0, 1, 2].map((s) => chance(cell.c, cell.r, 110 + k * 3 + s)) as [
				number,
				number,
				number
			];
			const size = 0.1 + 0.42 * own ** 3.5;
			put(sheet, cell, stoneOf(size, cell.far), u, v, size, own, say, FOOT);
		}
	if (steep && bed > 0.4 && edge > 0 && b < 0.05)
		put(sheet, cell, 'root', a, roll, 0.8 + 0.7 * a, a, say);
	if (bed < 0.1 || edge < -0.9) return;
	const bare = wornAt(sheet.meta.minX + cell.c, sheet.meta.minZ + cell.r);
	// Before one's feet a lawn is closed; farther off fewer and wider tufts do the same.
	const most = cell.far < 6 ? 15 : cell.far < 12 ? 10 : cell.far < 24 ? 5 : 3;
	const all = most * (1 - 0.85 * bare);
	for (let k = 0; k < all; k++) {
		const [u, v, own] = [0, 1, 2].map((s) => chance(cell.c, cell.r, 70 + k * 3 + s)) as [
			number,
			number,
			number
		];
		if (own > all - k) continue;
		// Few tufts far off stand for many near ones and are wider for it.
		const size = (0.24 + 0.4 * v * v) * (steep ? 1 : 0.7) * (1 + Math.min(cell.far / 40, 0.9));
		put(sheet, cell, 'tuft', u, v, size, own, say);
	}
}

const EDGE = 0.4;
/** Metres over the water between which a thing may lie. */
const ANY = [-9, 99] as const;
const FOOT = [-0.2, 0.3] as const;
function put(
	sheet: Strewn,
	{ c, r }: Cell,
	kind: Kind,
	a: number,
	b: number,
	size: number,
	roll: number,
	say: Say,
	between: readonly [low: number, high: number] = ANY
): void {
	const [x, z] = [sheet.meta.minX + c + a, sheet.meta.minZ + r + b];
	const { here } = sheet;
	let down = 0;
	if (kind === 'tuft' || kind === 'root') {
		const at = (dx: number, dz: number) =>
			sheet.read(x + dx, z + dz) ? here.level + here.bed : Number.NaN;
		const [fx, fz] = [at(EDGE, 0) - at(-EDGE, 0), at(0, EDGE) - at(0, -EDGE)];
		if (Number.isNaN(fx + fz)) return;
		down = Math.atan2(-fz, -fx);
	}
	if (!sheet.read(x, z)) return;
	if (here.bed < between[0] || here.bed > between[1]) return;
	if (kind === 'tuft' ? here.bed < 0.04 : here.edge < 0.1) return;
	// Past the outline the bank's own line only runs on under the lawn.
	const y = here.edge < 0 ? sheet.height(x, z) : here.level + here.bed;
	say({ kind, x, z, y, size, roll, down, wet: here.level, mossy: between === FOOT });
}

/** Everything around a place, cell by cell. `drawn` says no where somebody else owns the shore. */
export function strew(
	sheet: Strewn,
	x: number,
	z: number,
	drawn: (x: number, z: number) => boolean,
	say: Say
): void {
	const { minX, minZ } = sheet.meta;
	const { stony, bank, swing, edge, bed } = sheet.fields;
	const far_ = REACH.crumb[0];
	const [cx, cz] = [Math.floor(x - minX), Math.floor(z - minZ)];
	const cell: Cell = { c: 0, r: 0, far: 0, bed: 0, edge: 0 };
	// Near tiles first: when there is more than may be drawn, only the far end goes without.
	const tiles: [far: number, tc: number, tr: number][] = [];
	for (let tr = (cz - far_) >> 5; tr <= (cz + far_) >> 5; tr++)
		for (let tc = (cx - far_) >> 5; tc <= (cx + far_) >> 5; tc++)
			tiles.push([Math.hypot((tc + 0.5) * TILE - cx, (tr + 0.5) * TILE - cz), tc, tr]);
	tiles.sort((a, b) => a[0] - b[0]);
	for (const [, tc, tr] of tiles) {
		const first = sheet.index(tc * TILE, tr * TILE);
		if (first < 0) continue;
		for (let k = 0; k < TILE * TILE; k++) {
			const i = first + k;
			const [far, own] = [edge.at(i)!, stony.at(i)!];
			if (far <= -1) continue;
			[cell.c, cell.r] = [tc * TILE + (k & 31), tr * TILE + (k >> 5)];
			cell.far = Math.hypot(cell.c - cx, cell.r - cz);
			const heap = own > 0.8 && own < 0.92;
			if (cell.far > (heap ? far_ : REACH.tuft[0])) continue;
			cell.bed = bed.at(i)!;
			if (cell.bed < -1 || !drawn(minX + cell.c + 0.5, minZ + cell.r + 0.5)) continue;
			cell.edge = far;
			const runs = bank.at(i)!;
			if (heap) rubble(sheet, cell, say);
			else if (own > 0.92 || runs < 0.08 || swing.at(i)! <= 0.02) continue;
			else if (own < 0.42 || runs < 1) grown(sheet, cell, runs < 1, say);
			else if (cell.far < GRAVEL) gravel(sheet, cell, say);
		}
	}
}
