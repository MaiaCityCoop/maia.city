// The lanes people walk in. Each is a closed loop, out along one side of a walk and back along the
// other, and everyone on it has the same pace: so a person's place is a plain function of time,
// nobody runs into anybody, and a film can jump to any second.
import type { HeightAt } from '../../city/height';
import type { Place } from './chains';
import { type Corridor, corridors, type Gate } from './corridor';
import type { Chain } from './chains';
import type { Floor } from './floor';
import { between, chance, clamp } from './random';
import { CYCLE, type Signal, walks } from './signals';

export type Loop = {
	/** Its first sample, their number and the metres between two of them. */
	start: number;
	count: number;
	step: number;
	pace: number;
	place: Place;
	name: string;
	/** How many times the usual number of people walk here, and whether two fit side by side. */
	busy?: number;
	pairs?: boolean;
	/** Crossings with a light, in metres along the loop. */
	gates: { from: number; to: number; signal: Signal }[];
	minX: number;
	minZ: number;
	maxX: number;
	maxZ: number;
};
/** x, y, z and heading of every sample of every loop. Heading 0 looks north, turning clockwise. */
export type Ways = { at: number[]; loops: Loop[] };

const LANE = 0.92;
const STEP = 0.8;
export const PACE = { least: 1.1, most: 1.7 };
const paceFor = (place: Place, n: number) =>
	place === 'shop' || place === 'park'
		? between(1.12, 1.42, chance(n, 1))
		: between(1.2, 1.62, chance(n, 1));

type Raw = { x: number; z: number; s: number };

/** One loop at `share` of the room on each side; the ends are turned in a flat bow. */
function trace(c: Corridor, share: number, floor: Floor, seed: number): Raw[] {
	const n = c.x.length;
	const out: Raw[] = [];
	const put = (i: number, across: number, along: number) => {
		const wave = 0.16 * Math.sin(i * 0.21 + seed * 7) + 0.1 * Math.sin(i * 0.083 + seed * 3);
		const [tx, tz] = [c.nz[i]!, -c.nx[i]!];
		for (const pull of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.2, -2.2]) {
			const o = across + wave + pull;
			if (o > c.right[i]! + 0.2 || o < -c.left[i]! - 0.2) continue;
			const x = c.x[i]! + c.nx[i]! * o + tx * along;
			const z = c.z[i]! + c.nz[i]! * o + tz * along;
			const ok = floor.driven(x, z) || floor.room(x, z, 0.5);
			if (ok) return void out.push({ x, z, s: i });
		}
		if (floor.free(c.x[i]!, c.z[i]!) || floor.driven(c.x[i]!, c.z[i]!))
			out.push({ x: c.x[i]!, z: c.z[i]!, s: i });
	};
	const edge = (i: number, sign: 1 | -1) =>
		sign > 0 ? Math.max(c.right[i]! * share, 0.42) : -Math.max(c.left[i]! * share, 0.42);
	const turn = 4;
	for (let i = turn; i < n - turn; i++) put(i, edge(i, 1), 0);
	bow(n - 1 - turn, 1);
	for (let i = n - 1 - turn; i >= turn; i--) put(i, edge(i, -1), 0);
	bow(turn, -1);
	return out;

	function bow(i: number, way: 1 | -1): void {
		const [r, l] = [edge(i, 1), edge(i, -1)];
		const mid = (r + l) / 2;
		const half = (r - l) / 2;
		const deep = Math.min(half, 1 + half * 0.25, turn - 0.4);
		const steps = Math.max(Math.round(half * 3), 4);
		for (let k = 1; k < steps; k++) {
			const a = (k / steps) * Math.PI;
			put(i, mid + half * Math.cos(a) * way, deep * Math.sin(a) * way);
		}
	}
}

/** Drops kinks and points that fold back, rounds the rest and spaces it evenly. */
function even(raw: Raw[]): Raw[] {
	let pts = raw.filter((p, i) => !i || Math.hypot(p.x - raw[i - 1]!.x, p.z - raw[i - 1]!.z) > 0.12);
	for (let pass = 0; pass < 3; pass++)
		pts = pts.map((p, i) => {
			const a = pts[(i + pts.length - 1) % pts.length]!;
			const b = pts[(i + 1) % pts.length]!;
			return { x: (a.x + 2 * p.x + b.x) / 4, z: (a.z + 2 * p.z + b.z) / 4, s: p.s };
		});
	const at = [0];
	pts.forEach((p, i) => {
		const q = pts[(i + 1) % pts.length]!;
		at.push(at[i]! + Math.hypot(q.x - p.x, q.z - p.z));
	});
	const total = at[at.length - 1]!;
	const count = Math.max(Math.round(total / STEP), 8);
	const out: Raw[] = [];
	let k = 0;
	for (let i = 0; i < count; i++) {
		const d = (i / count) * total;
		while (at[k + 1]! < d) k++;
		const t = (d - at[k]!) / (at[k + 1]! - at[k]! || 1);
		const [p, q] = [pts[k]!, pts[(k + 1) % pts.length]!];
		out.push({ x: between(p.x, q.x, t), z: between(p.z, q.z, t), s: t < 0.5 ? p.s : q.s });
	}
	return out;
}

const lengthOf = (pts: Raw[]) => {
	let sum = 0;
	pts.forEach((p, i) => {
		const q = pts[(i + 1) % pts.length]!;
		sum += Math.hypot(q.x - p.x, q.z - p.z);
	});
	return sum;
};

/** Where a loop runs over a gated crossing: once on the way out, once on the way back. */
function gatesOf(pts: Raw[], gates: Gate[], step: number): Loop['gates'] {
	const out: Loop['gates'] = [];
	for (const g of gates) {
		let from = -1;
		pts.forEach((p, i) => {
			const inside = p.s >= g.from && p.s <= g.to;
			if (inside && from < 0) from = i;
			if (from >= 0 && (!inside || i === pts.length - 1)) {
				out.push({ from: from * step, to: i * step, signal: g.signal });
				from = -1;
			}
		});
	}
	return out;
}

/** With lights on the way a lap must last whole rounds of the lights, so nobody ever meets red. */
function paceWith(length: number, gated: boolean, wish: number): number | null {
	if (!gated) return wish;
	for (const rounds of [Math.round(length / (wish * CYCLE)), 0, 1, 2, 3, 4, 5, 6, 7, 8]) {
		const pace = rounds ? length / (rounds * CYCLE) : 0;
		if (pace >= PACE.least && pace <= PACE.most) return pace;
	}
	return null;
}

/** True when someone who starts here at second 0 reaches every crossing while it is theirs. */
export function meetsGreen(loop: Loop, start: number): boolean {
	const long = loop.count * loop.step;
	return loop.gates.every(({ from, signal }) => {
		const when = ((((from - start) % long) + long) % long) / loop.pace;
		return walks(signal.turn, signal, when);
	});
}

const open = (floor: Floor) => (x: number, z: number) => !floor.wall(x, z);

/** Rounding a corner may cut it; whoever would brush the wall is moved half a step away from it.
 * Tells whether somebody was. */
function aside(p: Raw, floor: Floor): boolean {
	const free = open(floor);
	if (floor.room(p.x, p.z, 0.5, free)) return false;
	const out = floor.toward(p.x, p.z, 2.5, (x, z) => floor.room(x, z, 0.8, free));
	if (!out) return false;
	p.x += out.x * out.far;
	p.z += out.z * out.far;
	return true;
}

type Ground = { floor: Floor; height: HeightAt };
function add(ways: Ways, c: Corridor, raw: Raw[], pairs: boolean, ground: Ground): void {
	const { floor, height } = ground;
	if (raw.length < 12) return;
	const reverse = chance(ways.loops.length, 5) < 0.5;
	let pts = even(reverse ? raw.reverse() : raw);
	for (let pass = 0, moved = true; pass < 3; pass++) {
		if (moved) {
			moved = false;
			for (const p of pts) if (aside(p, floor)) moved = true;
		}
		pts = even(pts);
	}
	// A lane that still cuts through a corner has no room there; the next one has.
	if (pts.some((p) => !floor.room(p.x, p.z, 0.5, open(floor)))) return;
	const step = lengthOf(pts) / pts.length;
	const gates = gatesOf(pts, c.gates, step);
	const pace = paceWith(pts.length * step, gates.length > 0, paceFor(c.place, ways.loops.length));
	if (pace === null) return;
	const loop: Loop = {
		start: ways.at.length / 4,
		count: pts.length,
		step,
		pace,
		place: c.place,
		name: c.name,
		// Two abreast need more room than one, everywhere on the lap.
		...{ busy: c.busy, pairs: pairs && pts.every((p) => floor.room(p.x, p.z, 0.85, open(floor))) },
		gates,
		minX: Math.min(...pts.map((p) => p.x)),
		minZ: Math.min(...pts.map((p) => p.z)),
		maxX: Math.max(...pts.map((p) => p.x)),
		maxZ: Math.max(...pts.map((p) => p.z))
	};
	pts.forEach((p, i) => {
		const a = pts[(i + pts.length - 1) % pts.length]!;
		const b = pts[(i + 1) % pts.length]!;
		// On a road people step down from the kerb over a stride, not in one frame.
		const step = (floor.lift(p.x, p.z) * 2 + floor.lift(a.x, a.z) + floor.lift(b.x, b.z)) / 4;
		ways.at.push(p.x, height(p.x, p.z) + step, p.z, Math.atan2(b.x - a.x, -(b.z - a.z)));
		floor.walk(p.x, p.z, 0.5);
	});
	ways.loops.push(loop);
}

const RANK: Record<Place, number> = { shop: 0, old: 1, walk: 2, park: 3, yard: 4 };

export function layLoops(chains: Chain[], floor: Floor, signals: Signal[], height: HeightAt): Ways {
	const ways: Ways = { at: [], loops: [] };
	const long = (c: Chain) => c.line.length;
	const rank = (c: Chain) => RANK[c.place] + (c.late ? 9 : 0);
	const order = [...chains].sort((a, b) => rank(a) - rank(b) || long(b) - long(a));
	for (const chain of order)
		for (const c of corridors(chain, floor, signals)) {
			const room = c.left.map((l, i) => l + c.right[i]!).sort((a, b) => a - b);
			const usual = room[Math.floor(room.length * 0.3)]!;
			const lanes = clamp(Math.floor(usual / 2 / LANE), 1, 11);
			// All lanes are traced before any is claimed, or the first would block the rest.
			const traced = Array.from({ length: lanes }, (_, k) =>
				trace(c, (k + 0.55) / lanes, floor, chance(ways.loops.length + k, 9))
			);
			const pairs = c.place === 'shop' || c.place === 'old' || usual / lanes > 2.7;
			for (const raw of traced) add(ways, c, raw, pairs, { floor, height });
		}
	return ways;
}
