// Seven thousand seats as a list of places: which table stands where, who has a seat at it and how
// full the garden must be before they come. Pure sums over the map, so a gate can ask whether a
// table stands in a trunk or on a way.
import type { Pt } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { place, TABLE } from '../../lake/seehaus/plan';
import { chance } from '../../people/random';
import { made } from '../../render/queue';
import { HUTS, inside, LAID, toHut, TOWER, toLine, WAYS } from '../site';

export type Trunk = { x: number; z: number; tall: number; wide: number; kind: number };
export type TableSet = {
	x: number;
	z: number;
	/** 0: its long side runs east-west; it grows clockwise seen from above. */
	turn: number;
	rank: number;
	seed: number;
};
export type Seat = {
	x: number;
	z: number;
	heading: number;
	table: number;
	/** Where the seat is in the table's own frame. */
	at: Pt;
	rank: number;
	seed: number;
	child: boolean;
};

/** The city's mapped trees that reach over the garden. */
export function trunksOf(props: Arrays): Trunk[] {
	const { at, trees } = props as { at: Int32Array; trees: Uint8Array };
	const out: Trunk[] = [];
	for (let i = 0; i < trees.length / 3; i++) {
		const [x, z] = [at[i * 3 + 1]! / 100, at[i * 3 + 2]! / 100];
		if (x < 1195 || x > 1340 || z < -1785 || z > -1620) continue;
		const [kind, tall, wide] = [trees[i * 3]!, trees[i * 3 + 1]! / 10, trees[i * 3 + 2]! / 10];
		out.push({ x, z, tall, wide, kind });
	}
	return out;
}
/** Metres a trunk is thick at the foot, from its middle. */
export const thick = (t: Trunk) => 0.16 + t.tall * 0.014;

/** Tables stand end to end in fours and back to back in rows of four; ways for trays between. */
const PITCH = { along: 2.3, every: 4, gap: 1.15, across: 1.86, rows: 4, lane: 0.95 } as const;
/** The rows' directions: one part of the garden after the other, by the ways that bound it. */
const FIELDS: readonly { ring: readonly Pt[]; turn: number }[] = [
	{
		turn: 0.03,
		ring: [
			[1246, -1740],
			[1246, -1674],
			[1330, -1674],
			[1330, -1740]
		]
	},
	{
		turn: -0.33,
		ring: [
			[1210, -1674],
			[1210, -1630],
			[1262, -1630],
			[1247, -1674]
		]
	},
	{
		turn: 0.08,
		ring: [
			[1262, -1630],
			[1330, -1630],
			[1330, -1674],
			[1247, -1674]
		]
	},
	{
		turn: 0,
		ring: [
			[1210, -1674],
			[1246, -1674],
			[1246, -1725],
			[1210, -1725]
		]
	}
];

/** Metres of free ground around a point, to whatever a table must not touch. */
function room(trunks: readonly Trunk[], x: number, z: number): number {
	let least = Math.hypot(x - TOWER.x, z - TOWER.z) - TOWER.r - 1.6;
	for (const t of trunks) {
		const off = Math.hypot(t.x - x, t.z - z);
		if (off < least + 1) least = Math.min(least, off - thick(t) - 0.12);
	}
	for (const { line, wide } of WAYS) least = Math.min(least, toLine(line, x, z) - wide / 2 - 0.1);
	// A queue stands before every counter.
	for (const h of HUTS) least = Math.min(least, toHut(h, x, z) - 2.6);
	return least;
}

/** What a table with its benches takes: points along its middle and both benches. */
const FOOT: readonly Pt[] = [-0.72, 0, 0.72].flatMap((b): Pt[] =>
	[-1.1, -0.55, 0, 0.55, 1.1].map((a) => [a, b])
);

function* field(k: number, trunks: readonly Trunk[]): Generator<void, TableSet[]> {
	const { ring, turn } = FIELDS[k]!;
	const out: TableSet[] = [];
	const middle = { x: 1262, z: -1692, turn };
	const { along, every, gap, across, rows, lane } = PITCH;
	for (let row = -44; row <= 44; row++) {
		if (row % 8 === 0) yield;
		for (let i = -40; i <= 40; i++) {
			const seed = (k * 128 + row + 64) * 128 + i + 64;
			const a = i * along + Math.floor(i / every) * gap + (chance(seed, 1) - 0.5) * 0.04;
			const b = row * across + Math.floor(row / rows) * lane + (chance(seed, 2) - 0.5) * 0.12;
			const [x, z] = place(middle, a, b);
			if (!inside(ring, x, z) || !inside(LAID, x, z)) continue;
			const t = { x, z, turn: turn + (chance(seed, 3) - 0.5) * 0.03, seed };
			const close = trunks.filter((o) => Math.abs(o.x - x) < 4 && Math.abs(o.z - z) < 4);
			const free = FOOT.every(([u, v]) => {
				const [px, pz] = place(t, u, v);
				return inside(LAID, px, pz) && room(close, px, pz) > 0;
			});
			// Near the tower and the kitchens the tables fill first.
			const near = Math.hypot(x - 1262, z + 1680) / 70;
			if (free) out.push({ ...t, rank: 0.32 * Math.min(near, 1) + chance(seed, 4) * 0.67 });
		}
	}
	return out;
}

/** Every table of the garden, trunks, ways and queues left free. */
export function* laidTables(trunks: readonly Trunk[]): Generator<void, TableSet[]> {
	const near = trunks.filter((t) => inside(LAID, t.x, t.z) || toLine(LAID, t.x, t.z) < 3);
	const out: TableSet[] = [];
	// Where two parts of the garden meet, the first one there keeps its place.
	for (let k = 0; k < FIELDS.length; k++) {
		const own = yield* field(k, near);
		yield;
		for (const t of own) if (out.every((o) => apart(o, t))) out.push(t);
	}
	return out;
}
export const tablesAt = (trunks: readonly Trunk[]): TableSet[] => made(laidTables(trunks));
/** Metres between two tables beyond which nothing of them can touch. */
const CLEAR = [TABLE.long, 2 * TABLE.bench + 0.35] as const;
const REACH = Math.hypot(...CLEAR);
function apart(a: TableSet, b: TableSet): boolean {
	const [dx, dz] = [a.x - b.x, a.z - b.z];
	if (Math.abs(dx) > REACH || Math.abs(dz) > REACH) return true;
	const [c, s] = [Math.cos(a.turn), Math.sin(a.turn)];
	return Math.abs(dx * c + dz * s) > CLEAR[0] || Math.abs(-dx * s + dz * c) > CLEAR[1];
}

/** Four on each bench. */
const SPOTS = [-0.81, -0.27, 0.27, 0.81] as const;
export const SEATS_PER_TABLE = SPOTS.length * 2;
/** Of the seven thousand seats so many are ever taken; everyone beyond is a shape in the dusk. */
const TAKEN = 0.2;

/** Who sits where. Parties sit together, face to face, so a table is empty or lively. */
export function seatsAt(tables: readonly TableSet[]): Seat[] {
	const out: Seat[] = [];
	tables.forEach((t, table) => {
		const luck = chance(t.seed, 11);
		if (luck > TAKEN * 1.9) return;
		const full = 3 + Math.floor(chance(t.seed, 12) ** 0.8 * 5.9);
		const from = Math.floor(chance(t.seed, 13) * (SPOTS.length - Math.ceil(full / 2) + 1));
		for (let n = 0; n < full; n++) {
			const side = n % 2 ? 1 : -1;
			const seed = t.seed * 16 + n;
			const u = SPOTS[from + (n >> 1)];
			if (u === undefined) continue;
			const at: Pt = [u + (chance(seed, 14) - 0.5) * 0.08, side * (TABLE.bench + 0.01)];
			const [x, z] = place(t, ...at);
			out.push({
				...{ x, z, table, at, seed, child: chance(seed, 15) < 0.06 },
				heading: t.turn + (side > 0 ? 0 : Math.PI) + (chance(seed, 16) - 0.5) * 0.3,
				rank: Math.min(t.rank * 0.94 + chance(seed, 17) * 0.05, 0.99)
			});
		}
	});
	return out;
}
