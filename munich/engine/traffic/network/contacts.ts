// Where trams and road traffic share their ground: which path, from where to where, and what lies
// side by side in between.
import { Near, type Sample } from './near';
import type { Paths, Spot } from './paths';

/** Where a tram route shares its ground with another path: metres along both. */
export type Contact = {
	route: number;
	path: number;
	t0: number;
	t1: number;
	p0: number;
	p1: number;
	/** 1 both ways alike, 0 across or against each other. */
	same: boolean;
	/** Places side by side, metres along the track and along the path. */
	ts: Float32Array;
	ps: Float32Array;
};
type Open = Contact & { dot: number; n: number; rows: [number, number, number][] };
const NONE = new Float32Array(0);

function read(from: Float32Array, to: Float32Array, at: number): number {
	const n = from.length;
	if (at <= from[0]!) return to[0]! + at - from[0]!;
	if (at >= from[n - 1]!) return to[n - 1]! + at - from[n - 1]!;
	let [low, high] = [0, n - 1];
	while (high - low > 1) {
		const mid = (low + high) >> 1;
		if (from[mid]! <= at) low = mid;
		else high = mid;
	}
	const share = (at - from[low]!) / (from[high]! - from[low]!);
	return to[low]! + (to[high]! - to[low]!) * share;
}
/** The place on the path beside a place on the track, and the other way round. */
export const pathAt = (c: Contact, t: number) => read(c.ts, c.ps, t);
export const trackAt = (c: Contact, p: number) => read(c.ps, c.ts, p);

export function* walk(paths: Paths, path: number, step: number): Generator<Sample> {
	const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	const n = Math.max(1, Math.ceil(paths.length[path]! / step));
	for (let i = 0; i <= n; i++) {
		const s = (i / n) * paths.length[path]!;
		paths.at(path, s, spot);
		yield { path, s, ...spot };
	}
}

/** The rows of one shared stretch, boiled down to where it starts, ends and what lies between. */
function settle(c: Open, paths: Paths, rails: number): Contact {
	const whole = c.p1 - c.p0 > 0.8 * paths.length[c.path]!;
	const { dot, n, rows, ...rest } = c;
	rest.same = dot / n > (whole ? 0.75 : 0.9);
	let high = -1;
	const good = rows.filter((row) => row[1] > high && (high = row[1]) >= 0);
	rest.ts = Float32Array.from(good, (row) => row[0]);
	rest.ps = Float32Array.from(good, (row) => row[1]);
	// Samples lie a step apart, so the ground they share reaches a little further. Trams wait well
	// clear of each other's points.
	const more = rest.path >= rails && !rest.same ? 4 : 1;
	rest.t0 -= more;
	rest.t1 += more;
	rest.p0 = Math.max(rest.p0 - more, 0);
	rest.p1 += more;
	return rest;
}

/** Buses share the streets with cars, not their rails: their lines come later in the list of paths. */
export type Street = { first: number; reach: (path: number) => number };

/** Metres from a track within which a lane that runs exactly against it is barred by a tram: the
 * widest van passes one at 2.16. Whoever comes the other way beside the rails would else wait for
 * every tram on its own track, and that one for somebody who waits for them. */
const PASSES = 2.3;

/** The paths of the cars in places two metres apart. */
export function* nearOf(paths: Paths, rails: number): Generator<void, Near> {
	const near = new Near();
	for (let p = 0; p < rails; p++) {
		for (const s of walk(paths, p, 2)) near.add(s);
		if (p % 32 === 31) yield;
	}
	return near;
}

export function* contactsOf(
	paths: Paths,
	rails: number,
	routes: number,
	near: Near,
	{ first, reach }: Street = { first: rails, reach: () => 2.55 }
): Generator<void, Contact[]> {
	const step = 2;
	const out: Contact[] = [];
	for (let r = 0; r < routes; r++) {
		const open = new Map<number, Open>();
		const close = (c: Open) => out.push(settle(c, paths, rails));
		const track = [...walk(paths, first + r, step)];
		for (const [i, t] of track.entries()) {
			// A section is straight, so in a curve its middle leans inwards.
			const a = track[Math.max(i - 2, 0)]!;
			const b = track[Math.min(i + 2, track.length - 1)]!;
			const bend = Math.abs(a.dx * b.dz - a.dz * b.dx) / Math.max(b.s - a.s, 1);
			const lean = Math.min(bend * 11, 0.6);
			for (const q of near.around(t.x, t.z, 2.55 + lean)) {
				const d = (q.x - t.x) ** 2 + (q.z - t.z) ** 2;
				if (q.path === first + r || d > (reach(q.path) + lean) ** 2) continue;
				// Two tracks side by side lie closer than a car would: trams are built to pass.
				if (q.path >= rails && d > 2.45 ** 2) continue;
				const dot = q.dx * t.dx + q.dz * t.dz;
				if (first === rails && dot < -0.99 && d > (PASSES + lean) ** 2) continue;
				const c = open.get(q.path);
				if (c && t.s - c.t1 < 9 && Math.abs(q.s - (c.p0 + c.p1) / 2) < (c.p1 - c.p0) / 2 + 9) {
					c.t1 = t.s;
					c.p0 = Math.min(c.p0, q.s);
					c.p1 = Math.max(c.p1, q.s);
					c.dot += dot;
					c.n++;
					const row = c.rows.at(-1)!;
					if (row[0] < t.s) c.rows.push([t.s, q.s, d]);
					else if (d < row[2]) [row[1], row[2]] = [q.s, d];
					continue;
				}
				if (c) close(c);
				open.set(q.path, {
					route: r,
					path: q.path,
					t0: t.s,
					t1: t.s,
					p0: q.s,
					p1: q.s,
					same: false,
					ts: NONE,
					ps: NONE,
					dot,
					n: 1,
					rows: [[t.s, q.s, d]]
				});
			}
			for (const [k, c] of open)
				if (t.s - c.t1 >= 9) {
					close(c);
					open.delete(k);
				}
		}
		for (const c of open.values()) close(c);
		yield;
	}
	return out;
}

/** Two tracks close together are crossed in one go: nobody waits between them. */
export function joinZones(contacts: Contact[], rails: number): void {
	const byPath = new Map<number, Contact[]>();
	for (const c of contacts)
		if (!c.same && c.path < rails) byPath.set(c.path, [...(byPath.get(c.path) ?? []), c]);
	for (const list of byPath.values()) {
		list.sort((a, b) => a.p0 - b.p0);
		let zone: Contact[] = [];
		let end = -Infinity;
		const close = () => {
			const from = zone[0]?.p0 ?? 0;
			for (const c of zone) [c.p0, c.p1] = [from, end];
		};
		for (const c of list) {
			if (c.p0 > end + 6) {
				close();
				zone = [];
				end = -Infinity;
			}
			zone.push(c);
			end = Math.max(end, c.p1);
		}
		close();
	}
}
