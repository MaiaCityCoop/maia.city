// The lanes people walk in. Each is a closed loop, out along one side of a walk and back along the
// other, and everyone on it has the same pace: so a person's place is a plain function of time,
// nobody runs into anybody, and a film can jump to any second. Every loop is led round what stands
// there (route.ts); where nothing passes it ends, and people turn before the obstacle.
import type { HeightAt } from '../../../city/height';
import type { Chain, Place } from '../chains';
import { type Corridor, corridors, type Gate } from '../corridor';
import type { Floor } from '../floor';
import { type Loop, PACE, type Ways } from '../loops';
import { between, chance, clamp } from '../random';
import { CYCLE, type Signal } from '../signals';
import { made } from '../../render/queue';
import type { Bodies } from './bodies';
import { ABREAST, Beside, CLEAR, type Ground, Router } from './route';

const LANE = 0.92;
const STEP = 0.8;
/** Metres a walk keeps free at both ends to turn round, and the shortest stretch worth walking. */
const [TURN, SHORT] = [4, 12] as const;
/** Whoever would walk into somebody stays at home (meet.ts), so more people are asked out. */
const MORE = 1.3;
/** Half the breadth of the narrowest turn, in metres. */
const TIGHT = 0.34;
/** Nobody's shoulder may come closer than this to a body. */
const BRUSH = 0.24;
const paceFor = (place: Place, n: number) =>
	place === 'shop' || place === 'park'
		? between(1.12, 1.42, chance(n, 1))
		: between(1.2, 1.62, chance(n, 1));

/** `g` is the room round a point, once it is known. */
type Raw = { x: number; z: number; s: number; g?: number };
/** One side of a loop: the row it begins at and its metres across from there on. */
type Side = { from: number; line: Float32Array };
/** Its share of the room on each side, how many lanes lie outside of it, and whether two fit. */
type Lane = { share: number; within: number; wide: boolean };

export class Layer {
	readonly ways: Ways = { at: [], loops: [] };
	private readonly sides: readonly [Router, Router];
	private readonly ground: Ground;

	constructor(
		private readonly floor: Floor,
		private readonly bodies: Bodies,
		private readonly height: HeightAt,
		swept?: Bodies
	) {
		this.ground = { floor, bodies, swept };
		this.sides = [new Router(this.ground), new Router(this.ground)];
	}

	private open = (x: number, z: number) => !this.floor.wall(x, z);
	private firm = (x: number, z: number) => this.floor.walkable(x, z);

	*walk(c: Corridor): Generator<void, void> {
		const room = c.left.map((l, i) => l + c.right[i]!).sort((a, b) => a - b);
		const usual = room[Math.floor(room.length * 0.3)]!;
		const lanes = clamp(Math.floor(usual / 2 / LANE), 1, 11);
		// All lanes are traced before any is claimed, or the first would block the rest.
		const beside = new Beside(c.x.length);
		const seed = this.ways.loops.length;
		const wide = c.place === 'shop' || c.place === 'old' || usual / lanes > 2.7;
		const traced: Raw[][][] = [];
		for (let k = 0; k < lanes; k++) {
			const lane = { share: (k + 0.55) / lanes, within: lanes - 1 - k, wide };
			traced.push(this.trace(c, lane, seed + k, beside));
			yield;
		}
		for (const raw of traced.flat()) {
			this.add(c, raw, wide);
			yield;
		}
	}

	/** The loops at `share` of the room on each side; one inside `within` others turns before them. */
	private trace(c: Corridor, lane: Lane, own: number, beside: Beside): Raw[][] {
		const n = c.x.length;
		const { share, within, wide } = lane;
		const seed = chance(own, 9);
		const wave = (i: number) =>
			0.16 * Math.sin(i * 0.21 + seed * 7) + 0.1 * Math.sin(i * 0.083 + seed * 3);
		const [right, left] = [1, -1].map((sign) =>
			Float32Array.from(
				{ length: n },
				(_, i) => sign * Math.max((sign > 0 ? c.right : c.left)[i]! * share, 0.42) + wave(i)
			)
		) as [Float32Array, Float32Array];
		const out: Raw[][] = [];
		const early = Math.min(within * 0.8, n / 5);
		const last = Math.floor(n - 1 - TURN - early);
		for (let from = Math.ceil(TURN + early); from < last - SHORT; ) {
			const [a, b] = this.sides;
			const end = Math.min(
				a.go(c, right, from, last, beside, wide),
				b.go(c, left, from, last, beside, wide)
			);
			if (end - from >= SHORT) {
				const [r, l] = [a.line(right, from, end), b.line(left, from, end)];
				const loop = this.close(c, { from, line: r }, { from, line: l }, end);
				if (loop) {
					out.push(loop);
					for (let i = from; i <= end; i++) {
						beside.add(i, r[i - from]!);
						beside.add(i, l[i - from]!);
					}
				}
			}
			from = Math.max(end, from) + 1;
		}
		return out;
	}

	/** Joins both sides with a flat bow at each end, as near to the ends as there is room for one. */
	private close(c: Corridor, r: Side, l: Side, end: number): Raw[] | null {
		const [a, b] = [this.bow(c, r, l, r.from, 1, end), this.bow(c, r, l, end, -1, r.from)];
		if (!a || !b || b.row - a.row < SHORT) return null;
		const at = (i: number, across: number): Raw => ({
			x: c.x[i]! + c.nx[i]! * across,
			z: c.z[i]! + c.nz[i]! * across,
			s: i
		});
		const out: Raw[] = [];
		for (let i = a.row; i <= b.row; i++) out.push(at(i, r.line[i - r.from]!));
		out.push(...b.points);
		for (let i = b.row; i >= a.row; i--) out.push(at(i, l.line[i - l.from]!));
		out.push(...a.points);
		return out;
	}

	/** The turn at the row next to `row` where it fits: from the right at the far end, else back. */
	private bow(c: Corridor, r: Side, l: Side, row: number, inward: 1 | -1, stop: number) {
		for (let i = row, tries = 0; i !== stop && tries < 14; i += inward, tries++) {
			const [ro, lo] = [r.line[i - r.from]!, l.line[i - l.from]!];
			const [mid, half] = [(ro + lo) / 2, Math.abs(ro - lo) / 2];
			// Whoever comes back must not brush whoever still goes there.
			if (half < TIGHT) continue;
			const [tx, tz] = [c.nz[i]!, -c.nx[i]!];
			const full = Math.min(half, 1 + half * 0.25, TURN - 0.4);
			const steps = Math.max(Math.round(half * 3), 4);
			for (const deep of [full, full * 0.5]) {
				const points = Array.from({ length: steps - 1 }, (_, k): Raw => {
					const turn = ((k + 1) / steps) * Math.PI;
					const across = mid - inward * half * Math.cos(turn);
					const along = -inward * deep * Math.sin(turn);
					return {
						x: c.x[i]! + c.nx[i]! * across + tx * along,
						z: c.z[i]! + c.nz[i]! * across + tz * along,
						s: i
					};
				});
				if (points.every((p) => this.firm(p.x, p.z) && this.bodies.gap(p.x, p.z) >= CLEAR))
					return { row: i, points };
			}
		}
		return null;
	}

	/** Rounding a corner may cut it; whoever would brush a wall or a post is moved aside. */
	private aside(p: Raw): boolean {
		if (this.floor.room(p.x, p.z, 0.5, this.open)) {
			p.g = this.bodies.gap(p.x, p.z);
			return p.g < CLEAR && this.bodies.push(p, CLEAR);
		}
		p.g = 0;
		const out = this.floor.toward(p.x, p.z, 2.5, (x, z) => this.floor.room(x, z, 0.8, this.open));
		if (!out) return false;
		p.x += out.x * out.far;
		p.z += out.z * out.far;
		return true;
	}

	/** Between two steps a thin post is easily missed: both are moved away from it. */
	private between(pts: Raw[]): boolean {
		let moved = false;
		const p: Raw = { x: 0, z: 0, s: 0 };
		pts.forEach((a, i) => {
			// So much room at one end is enough for the way to the other.
			if ((a.g ?? 0) > CLEAR + STEP * 0.7) return;
			const b = pts[(i + 1) % pts.length]!;
			for (const t of [0.3, 0.7]) {
				[p.x, p.z] = [between(a.x, b.x, t), between(a.z, b.z, t)];
				const [x, z] = [p.x, p.z];
				if (!this.bodies.push(p, CLEAR - 0.02)) continue;
				moved = true;
				for (const q of [a, b]) [q.x, q.z] = [q.x + p.x - x, q.z + p.z - z];
			}
		});
		return moved;
	}

	private add(c: Corridor, raw: Raw[], wide: boolean): void {
		if (raw.length < 12) return;
		const { floor, ways, bodies } = this;
		let pts = even(chance(ways.loops.length, 5) < 0.5 ? raw.reverse() : raw, 3);
		for (let pass = 0, moved = true; pass < 4 && moved; pass++) {
			moved = false;
			for (const p of pts) if (this.aside(p)) moved = true;
			if (this.between(pts)) moved = true;
			if (moved) pts = even(pts, pass < 3 ? 1 : 0);
		}
		this.between(pts);
		for (const p of pts) bodies.push(p, CLEAR - 0.04);
		// A lane that still cuts through a corner has no room there; the next one has.
		const cuts = (p: Raw) => !floor.room(p.x, p.z, 0.5, this.open) || bodies.gap(p.x, p.z) < BRUSH;
		const halfway = (p: Raw, i: number) => {
			const q = pts[(i + 1) % pts.length]!;
			return bodies.gap((p.x + q.x) / 2, (p.z + q.z) / 2) < BRUSH - 0.04;
		};
		if (pts.some(cuts) || pts.some(halfway)) return;
		const step = lengthOf(pts) / pts.length;
		const gates = gatesOf(pts, c.gates, step);
		const pace = paceWith(pts.length * step, gates.length > 0, paceFor(c.place, ways.loops.length));
		if (pace === null) return;
		const roomy = (p: Raw) =>
			floor.room(p.x, p.z, 0.85, this.open) && bodies.gap(p.x, p.z) >= ABREAST;
		ways.loops.push({
			start: ways.at.length / 4,
			count: pts.length,
			step,
			pace,
			place: c.place,
			name: c.name,
			// Two abreast need more room than one, everywhere on the lap.
			...{ busy: c.busy * MORE, pairs: wide && pts.every(roomy) && bendsWide(pts, step) },
			gates,
			minX: Math.min(...pts.map((p) => p.x)),
			minZ: Math.min(...pts.map((p) => p.z)),
			maxX: Math.max(...pts.map((p) => p.x)),
			maxZ: Math.max(...pts.map((p) => p.z))
		});
		this.write(pts);
	}

	private write(pts: readonly Raw[]): void {
		const { floor, height, ways } = this;
		pts.forEach((p, i) => {
			const a = pts[(i + pts.length - 1) % pts.length]!;
			const b = pts[(i + 1) % pts.length]!;
			// On a road people step down from the kerb over a stride, not in one frame.
			const step = (floor.lift(p.x, p.z) * 2 + floor.lift(a.x, a.z) + floor.lift(b.x, b.z)) / 4;
			ways.at.push(p.x, height(p.x, p.z) + step, p.z, Math.atan2(b.x - a.x, -(b.z - a.z)));
			floor.walk(p.x, p.z, 0.5);
		});
	}
}

/** Drops kinks and points that fold back, rounds the rest and spaces it evenly. */
function even(raw: Raw[], soft: number): Raw[] {
	let pts = raw.filter((p, i) => !i || Math.hypot(p.x - raw[i - 1]!.x, p.z - raw[i - 1]!.z) > 0.12);
	for (let pass = 0; pass < soft; pass++)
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

/** Whether two abreast keep apart in every bend: whoever walks inside must not turn on the spot. */
const bendsWide = (pts: readonly Raw[], step: number) =>
	pts.every((p, i) => {
		const a = pts[(i + pts.length - 1) % pts.length]!;
		const b = pts[(i + 1) % pts.length]!;
		const [ax, az, bx, bz] = [p.x - a.x, p.z - a.z, b.x - p.x, b.z - p.z];
		return Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) < step / 0.45;
	});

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

const RANK: Record<Place, number> = { shop: 0, old: 1, walk: 2, park: 3, yard: 4 };

type Town = Ground & { signals: Signal[]; height: HeightAt };
export const layLoops = (chains: Chain[], town: Town): Ways => made(looping(chains, town));

/** The same step by step, loop by loop. */
export function* looping(chains: Chain[], town: Town): Generator<void, Ways> {
	const { floor, bodies, swept, signals, height } = town;
	const layer = new Layer(floor, bodies, height, swept);
	const long = (c: Chain) => c.line.length;
	const rank = (c: Chain) => RANK[c.place] + (c.late ? 9 : 0);
	const order = [...chains].sort((a, b) => rank(a) - rank(b) || long(b) - long(a));
	for (const chain of order) {
		for (const c of corridors(chain, floor, signals)) yield* layer.walk(c);
		yield;
	}
	return layer.ways;
}
