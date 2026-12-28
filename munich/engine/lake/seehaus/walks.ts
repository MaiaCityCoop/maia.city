// Who is on their feet: waiters and guests with trays between the stalls and the tables, a queue at
// every counter, somebody behind it. Their ways are found once, around tables and trunks, on a
// grid of 25 centimetres; after that everyone's place is a plain function of time.
import type { Pt } from '../../../city/geo';
import { type Person, someone } from '../../people/crowd';
import type { Loop, Ways } from '../../people/loops';
import { chance } from '../../people/random';
import { made } from '../../render/queue';
import { toBank } from '../place';
import { floorAt } from './floor';
import { inside, place, room, TABLES } from './plan';
import { HUTS, TERRACE } from './site';

const CELL = 0.25;
const [X0, Z0, W, H] = [1645, -2582, 304, 320];

/** Metres a way must keep from a table's middle line and end, benches and sitters included. */
const [LONG, WIDE] = [1.36, 1.02];

/** Metres to whatever ends a way at a point: trunks, walls, huts, water. */
const spare = (x: number, z: number): number => Math.min(room(x, z) - 0.25, toBank(x, z) - 1);
/** Cells along the side of a block that is judged at once. */
const BLOCK = 8;

/** 1 where one can walk with a tray. */
export const open = (): Uint8Array => made(opened());
function* opened(): Generator<void, Uint8Array> {
	const free = new Uint8Array(W * H);
	const half = (BLOCK - 1) / 2;
	const reach = half * CELL * Math.SQRT2;
	for (let v = 0; v < H; v += BLOCK) {
		if (v % (BLOCK * 4) === 0) yield;
		for (let u = 0; u < W; u += BLOCK) {
			// A distance changes no faster than one walks: with room enough in its middle the whole
			// block is free, deep in the water none of it.
			const middle = spare(X0 + (u + half) * CELL, Z0 + (v + half) * CELL);
			if (middle < -1 - reach) continue;
			for (let j = v; j < v + BLOCK; j++)
				for (let i = u; i < u + BLOCK; i++) {
					const [x, z] = [X0 + i * CELL, Z0 + j * CELL];
					if ((middle > reach || spare(x, z) > 0) && !inside(TERRACE, x, z)) free[j * W + i] = 1;
				}
		}
	}
	for (const t of TABLES)
		for (let a = -LONG; a <= LONG; a += CELL / 2)
			for (let b = -WIDE; b <= WIDE; b += CELL / 2) {
				const [x, z] = place(t, a, b);
				const [i, j] = [Math.round((x - X0) / CELL), Math.round((z - Z0) / CELL)];
				if (i >= 0 && j >= 0 && i < W && j < H) free[j * W + i] = 0;
			}
	return free;
}

const middleOf = (c: number): Pt => [X0 + (c % W) * CELL, Z0 + Math.floor(c / W) * CELL];

/** The free cell nearest to a wish. */
function nearest(free: Uint8Array, wish: Pt): number {
	let [best, at] = [1e9, 0];
	for (let c = 0; c < free.length; c++) {
		if (!free[c]) continue;
		const [x, z] = middleOf(c);
		const far = Math.hypot(x - wish[0], z - wish[1]);
		if (far < best) [best, at] = [far, c];
	}
	return at;
}

/** The shortest way over free cells, step by step from one end; empty if there is none. */
export function wayBetween(free: Uint8Array, a: Pt, b: Pt): Pt[] {
	const [from, to] = [nearest(free, a), nearest(free, b)];
	const came = new Int32Array(W * H).fill(-1);
	came[to] = to;
	const line = [to];
	for (let n = 0; n < line.length && came[from] < 0; n++) {
		const c = line[n]!;
		const i = c % W;
		for (const step of [1, -1, W, -W, W + 1, W - 1, 1 - W, -W - 1]) {
			const next = c + step;
			if (next < 0 || next >= free.length || !free[next] || came[next]! >= 0) continue;
			if (Math.abs((next % W) - i) > 1) continue;
			came[next] = c;
			line.push(next);
		}
	}
	const out: Pt[] = [];
	if (came[from]! < 0) return out;
	for (let c = from; c !== to; c = came[c]!) out.push(middleOf(c));
	return out;
}

/** Rounds the stairs of the grid off and walks the line in even steps. */
function smooth(line: Pt[], step: number): Pt[] {
	let now = line;
	for (let n = 0; n < 7; n++)
		now = now.map((p, i) => {
			const [a, b] = [now[Math.max(i - 1, 0)]!, now[Math.min(i + 1, now.length - 1)]!];
			return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4];
		});
	const out: Pt[] = [now[0]!];
	let left = step;
	for (let i = 1; i < now.length; i++) {
		let [from, to] = [now[i - 1]!, now[i]!];
		let long = Math.hypot(to[0] - from[0], to[1] - from[1]);
		while (long >= left) {
			from = [
				from[0] + ((to[0] - from[0]) * left) / long,
				from[1] + ((to[1] - from[1]) * left) / long
			];
			out.push(from);
			long = Math.hypot(to[0] - from[0], to[1] - from[1]);
			left = step;
		}
		left -= long;
	}
	return out;
}

const STEP = 0.6;
/** Out along the right of a way and back along its other side, as one closed ring. */
function ring(way: Pt[], ways: Ways, name: string, pace: number): Loop {
	const beside = (line: Pt[]): Pt[] =>
		line.map((p, i) => {
			const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const l = Math.hypot(dx, dz) || 1;
			return [p[0] - (dz / l) * 0.2, p[1] + (dx / l) * 0.2];
		});
	const all = smooth([...beside(way), ...beside([...way].reverse())], STEP);
	const start = ways.at.length / 4;
	all.forEach((p, i) => {
		const [a, b] = [all[(i + all.length - 1) % all.length]!, all[(i + 1) % all.length]!];
		ways.at.push(p[0], floorAt(...p), p[1], Math.atan2(b[0] - a[0], a[1] - b[1]));
	});
	const [xs, zs] = [all.map((p) => p[0]), all.map((p) => p[1])];
	const loop: Loop = {
		...{ start, count: all.length, step: STEP, pace, name, place: 'yard', gates: [] },
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
	ways.loops.push(loop);
	return loop;
}

/** From which stall to which corner of the garden somebody is always on the way. */
const ERRANDS: readonly [hut: number, to: Pt][] = [
	[0, [1662, -2512]],
	[0, [1664.5, -2541]],
	[1, [1667, -2556]],
	[1, [1676, -2509]],
	[2, [1663, -2530]],
	[0, [1700, -2512]]
];

function* onTheWay(ways: Ways): Generator<void, Person[]> {
	const out: Person[] = [];
	const free = yield* opened();
	for (const [n, [hut, to]] of ERRANDS.entries()) {
		yield;
		const h = HUTS[hut]!;
		const way = wayBetween(free, [h.x - h.wide / 2 - 1.6, h.z], to);
		if (way.length < 20) continue;
		const loop = ring(way, ways, `errand ${n}`, 0.95 + chance(n, 1) * 0.2);
		const long = loop.count * loop.step;
		const count = Math.max(Math.floor(long / 13), 2);
		for (let i = 0; i < count; i++) {
			const seed = 6_000_000 + n * 64 + i;
			// Who comes from the stall carries, who goes there has their hands free.
			out.push(
				someone(seed, {
					...{ loop, start: ((i + chance(seed, 3) * 0.6) / count) * long, place: 'table' },
					...{ arms: i % 3 === 2 ? '' : 'push', rank: 0.08 + (0.8 * i) / count, seated: true }
				})
			);
		}
	}
	return out;
}

/** In front of the counters, one behind the other and in twos, and the staff inside. */
function atTheStalls(): Person[] {
	const out: Person[] = [];
	HUTS.forEach((h, n) => {
		const counts = h.name === 'kitchen' ? 9 : 5;
		for (let i = 0; i < counts; i++) {
			const seed = 6_100_000 + n * 64 + i;
			const along = ((i % 3) - 1) * h.deep * 0.3 + (chance(seed, 1) - 0.5) * 0.4;
			const x = h.x - h.wide / 2 - 0.85 - Math.floor(i / 3) * 0.75 - chance(seed, 2) * 0.15;
			const heading = Math.PI / 2 + (chance(seed, 3) - 0.5) * 0.7;
			const doing = chance(seed, 4) < 0.35 ? 'talk' : 'stand';
			const rank = 0.05 + (0.85 * i) / counts;
			if (TABLES.every((t) => Math.hypot(t.x - x, t.z - h.z - along) > 1.2))
				out.push(
					someone(seed, {
						x,
						z: h.z + along,
						heading,
						doing: chance(seed, 5) < 0.2 ? 'talk' : doing,
						place: 'table',
						rank,
						seated: true
					})
				);
			if (i > 2) continue;
			const z = h.z + (i - 1) * h.deep * 0.27;
			out.push(
				someone(seed + 32, {
					x: h.x - h.wide / 2 + 0.55,
					z,
					heading: -Math.PI / 2 + (chance(seed, 6) - 0.5),
					doing: 'talk',
					place: 'table',
					rank: 0.02 + i * 0.1,
					seated: true
				})
			);
		}
	});
	return out;
}

export type Afoot = { ways: Ways; people: Person[] };
export const onTheirFeet = (): Afoot => made(walking());
/** The same in pieces, for a garden somebody walks up to. */
export function* walking(): Generator<void, Afoot> {
	const ways: Ways = { at: [], loops: [] };
	return { ways, people: [...(yield* onTheWay(ways)), ...atTheStalls()] };
}
