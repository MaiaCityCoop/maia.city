// Lays a told way onto the ground: the timetable draws it along the middle of the street, a bus
// drives in its lane, comes to the kerb at a stop, and swings through a corner in a curve.
import type { Pt } from '../../../../city/geo';
import { pause } from '../../../render/queue';
import { CAR, type Net } from '../../network/lanes';
import { even, nearest } from '../../network/line';
import { SIZE } from '../kinds';
import { type Blocked, clearOf } from './clear';
import type { BusStreets, Under } from './streets';

/** Metres between two points of the way while it is laid. */
const STEP = 2;
const HALF = SIZE.bus.width / 2;
/** Metres between the bus and the kerb: at a stop, and at least while it drives. */
const AT_STOP = 0.3;
const PASSING = 0.35;
/** Metres it keeps right of the middle of a street with two directions, at the very least. */
const PASS = 1.36;
/** The same where buses share the bed of the tram: that is mapped as one narrow road, with a track
 * for each direction on it. */
const TRACK = 1.5;
const BED = 2.2;
/** Metres right of the track itself, so that two buses pass each other on the bed as trams do. */
const ASIDE = 0.12;
/** Metres right of the track on which trams come towards it. */
const CLEAR = 2.6;
/** Metres it leaves its own track at most, where the map draws both tracks too close together. */
const YIELD = 1.1;
/** Metres in which it comes to the kerb and leaves it again. */
const IN = 22;
const OUT = 18;
/** Metres to the bus's side over which it moves in one metre of way. */
const SLANT = 0.17;
/** How round a corner becomes: this many times each point goes to the middle of its neighbours. */
const ROUND = 22;
/** The same for where it has moved over: only the edge of the change. */
const EASE = 2;
/** Every how many places the street is looked up. */
const EACH = 3;
/** Metres beside the told way at which something is still the same street. */
const REACH = 12;

/** A stretch without a street of our map under it: metres on the finished way. */
export type Gap = { from: number; to: number; name: string; tunnel: boolean };
type Seat = { off: number; kerb: number };

const CELL = 12;
/** The lanes of the cars, found by place and direction. */
export class LaneMap {
	private readonly cells = new Map<number, { x: number; z: number; lane: number; at: Pt }[]>();
	private readonly half: Float32Array;

	constructor(private readonly net: Net) {
		const wide = new Map(net.graph.edges.map((e) => [e.id, e.width / 2]));
		this.half = Float32Array.from(net.lanes, (l) => wide.get(l.edge) ?? 3);
		for (const l of net.lanes) {
			if (!(l.use & CAR)) continue;
			l.line.forEach(([x, z], i) => {
				const [a, b] = [l.line[Math.max(i - 1, 0)]!, l.line[Math.min(i + 1, l.line.length - 1)]!];
				const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				const key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
				const one = { x, z, lane: l.id, at: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] as Pt };
				const cell = this.cells.get(key);
				if (cell) cell.push(one);
				else this.cells.set(key, [one]);
			});
		}
	}

	/** The lane at the kerb of a street, as metres right of a told place on its middle. */
	seat(p: Pt, dir: Pt, under: Under, inner: boolean): number | null {
		const [i, j] = [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)];
		let best: { off: number; slot: number } | null = null;
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++)
				for (const q of this.cells.get((i + a) * 4096 + j + b) ?? []) {
					if (q.at[0] * dir[0] + q.at[1] * dir[1] < 0.9) continue;
					const [dx, dz] = [q.x - p[0], q.z - p[1]];
					if (Math.abs(dx * dir[0] + dz * dir[1]) > 1.6) continue;
					const lane = this.net.lanes[q.lane]!;
					// The street under the way, not the one beside it.
					if (Math.abs(Math.hypot(q.x - under.x, q.z - under.z)) > under.half + 1) continue;
					const off = -dx * dir[1] + dz * dir[0];
					const slot = inner ? -lane.slot : lane.slot;
					if (!best || slot < best.slot) best = { off, slot };
				}
		return best ? best.off : null;
	}
}

const directions = (line: Pt[], by: number): Pt[] =>
	line.map((_, i) => {
		const [a, b] = [line[Math.max(i - by, 0)]!, line[Math.min(i + by, line.length - 1)]!];
		const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
	});

/** Where a bus keeps on a street outside the lanes of the cars, right of its middle. */
function keep({ half, street }: Under, against: boolean): number {
	if (against) return Math.max(half - HALF - PASSING, 0);
	if (street.oneway) return half < 4 ? 0 : Math.min(half - HALF - 0.6, half / 2);
	return Math.max(Math.min(half / 2, half - HALF - PASSING), Math.min(1.65, half - 0.9));
}

type Seats = (Seat | null)[];
function* seatsOf(
	line: Pt[],
	dirs: Pt[],
	streets: BusStreets,
	lanes: LaneMap
): Generator<void, Seats> {
	const seat = (i: number): Seat | null => {
		const [p, dir] = [line[i]!, dirs[i]!];
		const u = streets.under(p[0], p[1], dir[0], dir[1], REACH);
		if (!u) return null;
		// On the bed of the tram it drives where the tram of its direction does.
		const track = u.half < BED ? streets.track(p, dir) : null;
		if (track !== null) {
			const comes = streets.track(p, [-dir[0], -dir[1]]);
			const wide = comes === null ? 0 : Math.min(CLEAR - comes - track, YIELD);
			const off = track + Math.max(ASIDE, wide);
			return { off, kerb: off };
		}
		const middle = -(u.x - p[0]) * dir[1] + (u.z - p[1]) * dir[0];
		// The lane in the middle for whoever turns left soon.
		const soon = dirs[Math.min(i + 26, dirs.length - 1)]!;
		const left = dir[0] * soon[1] - dir[1] * soon[0] < -0.75;
		const against = u.street.oneway && u.dx * dir[0] + u.dz * dir[1] < 0;
		const alone = u.street.oneway && (against || !streets.meets(u));
		const lane = against ? null : lanes.seat(p, dir, u, left);
		const kerb = middle + u.half - HALF - AT_STOP;
		const least = middle + Math.min(1.5, u.half - HALF - 0.1);
		let off = lane === null ? middle + keep(u, against) : alone ? lane : Math.max(lane, least);
		// Two buses that meet have to pass, be the street ever so narrow.
		const pass = middle + (alone ? 0 : u.half < BED ? TRACK : PASS);
		const most = Math.max(kerb, pass);
		// Nor may it come too near to the trams that meet it on their own half of the street.
		const meets = streets.track(p, [-dir[0], -dir[1]]);
		if (meets !== null && meets > -0.5) off = Math.max(off, Math.min(CLEAR - meets, most));
		const low = u.half < BED || (u.street.oneway && !alone) ? pass : -Infinity;
		return { off: Math.max(Math.min(off, most), low), kerb: most };
	};
	// Every third place is asked for; between two alike the way keeps its place.
	const out: Seats = new Array(line.length).fill(null);
	for (let i = 0; i < line.length; i += EACH) {
		out[i] = seat(i);
		if (i % 32 < EACH) yield;
	}
	for (let i = 0; i < line.length; i++) {
		if (i % 64 === 63) yield;
		if (i % EACH === 0) continue;
		const before = i - (i % EACH);
		const [a, b] = [out[before], out[before + EACH]];
		if (!a || !b) {
			out[i] = seat(i);
			continue;
		}
		const t = (i % EACH) / EACH;
		out[i] = { off: a.off + (b.off - a.off) * t, kerb: a.kerb + (b.kerb - a.kerb) * t };
	}
	return out;
}

/** Fills what has no street from both sides, over longer stretches along the told way itself. */
function fill(seats: Seats): {
	off: number[];
	kerb: number[];
	holes: [number, number][];
} {
	const holes: [number, number][] = [];
	const off = seats.map((s) => s?.off ?? 0);
	const kerb = seats.map((s) => s?.kerb ?? s?.off ?? 0);
	for (let i = 0; i < seats.length; i++) {
		if (seats[i]) continue;
		let k = i;
		while (k < seats.length && !seats[k]) k++;
		const [a, b] = [seats[i - 1]?.off ?? 1.6, seats[k]?.off ?? 1.6];
		for (let n = i; n < k; n++) {
			const t = (n - i + 1) / (k - i + 1);
			off[n] = kerb[n] = k - i > 40 ? 1.6 : a + (b - a) * t;
		}
		if ((k - i) * STEP > 26 && k > i + 1) holes.push([i, k - 1]);
		i = k;
	}
	return { off, kerb, holes };
}

/** Lets nobody jump aside: a change is spread over the way before and after it. */
function gently(values: number[], slant: number): Float64Array {
	const n = values.length;
	const [up, down] = [new Float64Array(n), new Float64Array(n)];
	const near = new Float64Array(5);
	for (let i = 0; i < n; i++) {
		// The middle one of five: a single wrong place does not count.
		for (let k = 0; k < 5; k++) near[k] = values[Math.min(Math.max(i + k - 2, 0), n - 1)]!;
		up[i] = down[i] = near.sort()[2]!;
	}
	const by = slant * STEP;
	for (let i = 1; i < n; i++) up[i] = Math.min(up[i]!, up[i - 1]! + by);
	for (let i = n - 2; i >= 0; i--) up[i] = Math.min(up[i]!, up[i + 1]! + by);
	for (let i = 1; i < n; i++) down[i] = Math.max(down[i]!, down[i - 1]! - by);
	for (let i = n - 2; i >= 0; i--) down[i] = Math.max(down[i]!, down[i + 1]! - by);
	for (let i = 0; i < n; i++) up[i] = (up[i]! + down[i]!) / 2;
	return up;
}

/** A way moved to its right by so many metres at every place. */
const aside = (line: Pt[], dirs: Pt[], by: ArrayLike<number>): Pt[] =>
	line.map((p, i): Pt => [p[0] - dirs[i]![1] * by[i]!, p[1] + dirs[i]![0] * by[i]!]);

/** Rounds the corners; both ends stay where they are. */
function rounded(line: Pt[], times: number): Pt[] {
	for (const axis of [0, 1] as const) {
		const v = Float64Array.from(line, (p) => p[axis]);
		for (let r = 0; r < times; r++) {
			let before = v[0]!;
			for (let i = 1; i < v.length - 1; i++) {
				const own = v[i]!;
				v[i] = (before + 2 * own + v[i + 1]!) / 4;
				before = own;
			}
		}
		v.forEach((value, i) => (line[i]![axis] = value));
	}
	return line;
}

export type Laid = { line: Pt[]; halts: number[]; gaps: Gap[] };

/** The line a bus drives, with the metres at which its nose stands at each stop: laid step by step,
 * for one of them may be fifteen kilometres long. */
export function* follow(
	told: Pt[],
	stops: { x: number; z: number; along: number }[],
	streets: BusStreets,
	lanes: LaneMap,
	blocked: Blocked
): Generator<void, Laid> {
	const line = even(told, STEP);
	const dirs = directions(line, 2);
	const { off, kerb, holes } = fill(yield* seatsOf(line, dirs, streets, lanes));
	const soft = gently(off, SLANT);
	const side = Array.from(soft, (v, i) => {
		let share = 0;
		for (const { along } of stops) {
			const d = i * STEP - along;
			if (d < -IN - 13 || d > OUT + 4) continue;
			// The whole length of the bus stands along the kerb, its first door beside the sign.
			const t = d < -13 ? 1 + (d + 13) / IN : d > 2 ? 1 - (d - 2) / OUT : 1;
			share = Math.max(share, Math.min(Math.max(t, 0), 1));
		}
		const smooth = share * share * (3 - 2 * share);
		return v + Math.min(Math.max(kerb[i]! - v, 0), 4) * smooth;
	});
	yield;
	const bent = yield* pause(rounded(aside(line, dirs, side), ROUND));
	const ways = directions(bent, 2);
	const clear = yield* clearOf(bent, ways, streets, blocked, SLANT * STEP);
	const out = yield* pause(rounded(aside(bent, ways, clear), EASE));
	let from = 0;
	const at = [0];
	for (let i = 1; i < out.length; i++)
		at.push(at[i - 1]! + Math.hypot(out[i]![0] - out[i - 1]![0], out[i]![1] - out[i - 1]![1]));
	const halts = stops.map((s) => {
		// Only the part of the way around the stop: a line may pass the same place twice.
		const k = Math.round(s.along / STEP);
		const [a, b] = [Math.max(k - 20, 0), Math.min(k + 21, out.length)];
		const found = at[a]! + nearest(out.slice(a, Math.max(b, a + 2)), [s.x, s.z]).at + 1.2;
		from = Math.max(from + 1, found);
		return Math.min(from, at.at(-1)!);
	});
	const gaps: Gap[] = [];
	for (const [a, b] of holes) {
		yield;
		const m = line[Math.round((a + b) / 2)]!;
		const tunnel = streets.below(line.slice(a, b + 1));
		gaps.push({ from: at[a]!, to: at[b]!, name: streets.nameAt(m[0], m[1]), tunnel });
	}
	return { line: out, halts, gaps };
}
