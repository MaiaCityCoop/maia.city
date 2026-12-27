// The beer garden as a list of places: which table stands where, who has a seat at it and how full
// it must be before they come, what they have before them. Pure sums over site.ts, so a gate can
// ask whether a table stands in a tree. Photographs show how they stand: end-on to the water, one
// beside the other along the whole bank, so that every bench looks past its table at the lake.
import type { Pt } from '../../../city/geo';
import { chance } from '../../people/random';
import { pathNear, toBank } from '../place';
import { BLOCKS, FRONT, HUTS, LINKS, TERRACE } from './site';
import { SEEHAUS_TREES } from './trees';

/** `turn` 0: the long side runs east-west; it grows clockwise seen from above. */
export type TableSet = {
	x: number;
	z: number;
	turn: number;
	zone: 'front' | 'shade' | 'terrace';
	/** 0 fills up first. */
	rank: number;
	seed: number;
};
export const TABLE = { long: 2.2, wide: 0.7, high: 0.765, bench: 0.62, seat: 0.465 } as const;

/** From a table's own frame (x along it, z across) to the city's. */
export const place = (t: { x: number; z: number; turn: number }, x: number, z: number): Pt => [
	t.x + x * Math.cos(t.turn) - z * Math.sin(t.turn),
	t.z + x * Math.sin(t.turn) + z * Math.cos(t.turn)
];

export function inside(ring: readonly Pt[], x: number, z: number): boolean {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [a, b] = [ring[i]!, ring[j]!];
		if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0])
			hit = !hit;
	}
	return hit;
}

/** Metres from a point to an upright box on the ground; 0 inside. */
const toBox = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) =>
	Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));

/** The least room around a point: to trunks, walls and huts. */
export function room(x: number, z: number): number {
	let least = 99;
	for (const t of SEEHAUS_TREES)
		least = Math.min(least, Math.hypot(t.x - x, t.z - z) - 0.2 - t.tall * 0.014);
	for (const b of [...BLOCKS, ...LINKS])
		least = Math.min(least, toBox(x, z, b.x0, b.z0, b.x1, b.z1) - 0.4);
	for (const h of HUTS) {
		const [w, d] = [h.wide / 2, h.deep / 2];
		// People queue where the huts serve, on all sides towards the lake.
		least = Math.min(least, toBox(x, z, h.x - w - 1.4, h.z - d, h.x + w, h.z + d) - 0.5);
	}
	return least;
}

/** What a table with its benches needs, sampled along its edge and middle. */
function fits(t: TableSet, walk: number): boolean {
	for (const across of [-0.8, 0, 0.8])
		for (const along of [-1.1, -0.4, 0.4, 1.1]) {
			const [x, z] = place(t, along, across);
			if (room(x, z) < 0.08 || inside(TERRACE, x, z) || toBank(x, z) < 0.55) return false;
			if (pathNear(x, z).off < walk) return false;
		}
	return true;
}

/** Rows follow the bank, which bends once: a direction for each stretch of it. */
const RUNS = [
	{ from: -2578, to: -2553, dir: [0.02, 1] },
	{ from: -2553, to: -2531, dir: [-0.3, 0.954] },
	{ from: -2531, to: -2505, dir: [-0.5, 0.866] }
] as const;

/** Metres from one table's middle to the next: side by side along the bank, and end to end. */
const ALONG = 1.94;
const ACROSS = 2.42;

/** Where tables may stand at all: between terrace, garden pavilion, huts, wood and water. */
const LAID: readonly Pt[] = [
	[1654, FRONT.from],
	[1671, FRONT.from],
	[1671, -2562],
	[1682, -2552],
	[1682, -2536.6],
	[1693, -2536.6],
	[1693, -2527],
	[1706, -2525],
	[1716, -2524],
	[1716, FRONT.to - 1],
	[1690, FRONT.to + 1.5],
	[1640, FRONT.to + 1.5]
];

/** A place without tables before the terrace, where the ways meet; an evening photograph shows it. */
export const OPEN: readonly Pt[] = [
	[1677.4, -2546],
	[1677.4, -2556.6],
	[1672.4, -2557.4],
	[1669.6, -2560.8],
	[1664.6, -2570.5],
	[1659.4, -2570.5],
	[1659.4, -2548.5]
];

function run(k: number): TableSet[] {
	const { from, to, dir } = RUNS[k]!;
	const out: TableSet[] = [];
	const middle = (from + to) / 2;
	// Where the bank is at the middle of the stretch; rows are counted from there inland.
	let bank = 1640;
	while (toBank(bank, middle) <= 0) bank += 0.1;
	const [ux, uz] = dir;
	// Inland is square to the bank, and so is the long side of every table.
	const turn = Math.atan2(-ux, uz);
	for (let row = 0; row < 26; row++)
		for (let i = -18; i <= 18; i++) {
			const seed = (k * 32 + row) * 64 + i + 32;
			// A gap after every eighth table, and after every second row: the ways for the trays.
			const gaps = Math.floor((i + 40) / 8) - 5;
			const [a, b] = [
				i * ALONG + gaps * 0.85 + (chance(seed, 1) - 0.5) * 0.16,
				2 + row * ACROSS + (row > 1 ? 1.5 + ((row - 2) >> 1) * 1.05 : 0) + chance(seed, 2) * 0.16
			];
			const x = bank + uz * b + ux * a;
			const z = middle - ux * b + uz * a;
			if (z < from || z >= to || !inside(LAID, x, z)) continue;
			const front = pathNear(x, z).off < 6 && toBank(x, z) < 6;
			if (!front && inside(OPEN, x, z)) continue;
			out.push({
				...{ x, z, seed, zone: front ? 'front' : 'shade' },
				turn: turn + (chance(seed, 3) - 0.5) * 0.035,
				// By the water every seat is taken first.
				rank: front ? chance(seed, 4) * 0.62 : 0.12 + chance(seed, 4) * 0.88
			});
		}
	return out;
}

const apart = (a: TableSet, b: TableSet) => {
	const [dx, dz] = [a.x - b.x, a.z - b.z];
	const [c, s] = [Math.cos(a.turn), Math.sin(a.turn)];
	return Math.abs(dx * c + dz * s) > 2.24 || Math.abs(-dx * s + dz * c) > 1.76;
};

/** Every table of the beer garden, the mapped walk and the trunks left free. */
export const SETS: readonly TableSet[] = (() => {
	const out: TableSet[] = [];
	for (const t of [0, 1, 2].flatMap(run))
		if (fits(t, 1.05) && out.every((o) => apart(o, t) && apart(t, o))) out.push(t);
	return out;
})();

/** The tables with chairs on the terrace of the house, in even rows under large umbrellas. */
export const SERVED: readonly TableSet[] = (() => {
	const out: TableSet[] = [];
	for (let i = 0; i < 8; i++)
		for (let j = 0; j < 12; j++) {
			const [x, z] = [1672.9 + i * 2.32, -2577.4 + j * 2.24];
			const clear = [-1, 1].every((a) =>
				[-1, 1].every((b) => inside(TERRACE, x + a * 0.95, z + b * 1.05))
			);
			if (!clear || room(x, z) < 0.8) continue;
			const seed = 60000 + i * 16 + j;
			const turn = Math.PI / 2 + (chance(seed, 1) - 0.5) * 0.06;
			out.push({ x, z, turn, seed, zone: 'terrace', rank: chance(seed, 2) * 0.9 });
		}
	return out;
})();
export const TABLES: readonly TableSet[] = [...SETS, ...SERVED];
/** Half the length of a table; those on the terrace are for four. */
export const half = (t: TableSet): number => (t.zone === 'terrace' ? 0.64 : TABLE.long / 2);

export type Seat = {
	x: number;
	z: number;
	heading: number;
	/** Number of the table, and the seat's own place at it. */
	table: number;
	at: Pt;
	rank: number;
	seed: number;
	child: boolean;
};

/** Parties, not single guests: two to seven who came together and sit facing each other. */
function party(t: TableSet, table: number): Seat[] {
	const small = t.zone === 'terrace';
	const size = 2 + Math.floor(chance(t.seed, 11) ** 1.35 * (small ? 3 : 6));
	const [slots, step] = small ? [2, 0.62] : [4, 0.54];
	const from = chance(t.seed, 12) < 0.5 ? 0 : slots - 1;
	const out: Seat[] = [];
	for (let n = 0; n < size; n++) {
		const seed = t.seed * 16 + n;
		const side = n % 2 ? -1 : 1;
		const slot = Math.abs(from - (n >> 1));
		const along = (slot - (slots - 1) / 2) * step + (chance(seed, 13) - 0.5) * 0.11;
		const at: Pt = [along, side * TABLE.bench];
		const [x, z] = place(t, at[0], at[1]);
		out.push({
			...{ x, z, table, at, seed },
			heading: t.turn + (side > 0 ? 0 : Math.PI) + (chance(seed, 14) - 0.5) * 0.3,
			rank: Math.min(t.rank + chance(seed, 15) * 0.05, 0.999),
			child: size > 3 && chance(seed, 16) < 0.12
		});
	}
	return out;
}
export const SEATS: readonly Seat[] = TABLES.flatMap(party);

/** How full the garden is, 0 to 1: a warm evening fills it, rain and frost empty it. */
export function crowdNow(air: {
	hour: number;
	season: string;
	rain: number;
	snowfall: number;
	wet: number;
}): number {
	const day: readonly (readonly [number, number])[] = [
		[0, 0],
		[9.5, 0],
		[11, 0.16],
		[12.5, 0.48],
		[14, 0.42],
		[16, 0.6],
		[18, 0.93],
		[20, 1],
		[21.6, 0.9],
		[22.8, 0.35],
		[23.6, 0],
		[24, 0]
	];
	let share = 0;
	for (let i = 1; i < day.length; i++) {
		const [a, b] = [day[i - 1]!, day[i]!];
		if (air.hour >= a[0] && air.hour <= b[0])
			share = a[1] + ((b[1] - a[1]) * (air.hour - a[0])) / (b[0] - a[0]);
	}
	const mild = { summer: 1, spring: 0.7, autumn: 0.5 }[air.season] ?? 0;
	const foul = Math.min(air.rain * 2 + air.snowfall * 2 + air.wet * 0.75, 1);
	return share * mild * (1 - foul * 0.97);
}
