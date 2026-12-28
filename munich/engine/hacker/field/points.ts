// Where two tracks part: the rails that cross are open for a hand's breadth in front of the nose, so
// that the wheels' flanges get through, and opposite of it a short rail holds the other wheel.
import type { Pt } from '../../../city/geo';
import { made } from '../../render/queue';
import { GAUGE, type Track } from './tracks';

/** An opening in one rail, and the check rail beside the other: metres along the track. */
export type Cut = { from: number; to: number };
export type Check = { track: number; side: -1 | 1; at: number };
export type Points = { cuts: Map<string, Cut[]>; checks: Check[] };

type Piece = { track: number; side: -1 | 1; a: Pt; b: Pt; from: number; long: number };
const WIDE = 12;
const key = (u: number, v: number): number => u * 100_000 + v;
export const railOf = (track: number, side: number): string => `${track}:${side}`;

/** One point of a track's line moved to a rail of it, with the way to its right. */
export function beside(line: readonly Pt[], i: number, t: number): { at: Pt; right: Pt } {
	const [p, q] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
	const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
	const right: Pt = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
	const [x, z] = line[i]!;
	return { at: [x + right[0] * t, z + right[1] * t], right };
}

/** How far along a and b two pieces cross, as shares, and the sine of the angle between them. */
function cross(p: Piece, q: Piece): { u: number; v: number; sine: number } | null {
	const [dx, dz, ex, ez] = [
		p.b[0] - p.a[0],
		p.b[1] - p.a[1],
		q.b[0] - q.a[0],
		q.b[1] - q.a[1]
	] as const;
	const det = dx * ez - dz * ex;
	const sine = Math.abs(det) / (p.long * q.long || 1);
	if (sine < 0.03) return null;
	const [ox, oz] = [q.a[0] - p.a[0], q.a[1] - p.a[1]];
	const u = (ox * ez - oz * ex) / det;
	const v = (ox * dz - oz * dx) / det;
	return u >= 0 && u < 1 && v >= 0 && v < 1 ? { u, v, sine } : null;
}

export const pointsOf = (tracks: readonly Track[]): Points => made(pointsIn(tracks));

/** The same a few tracks at a time. */
export function* pointsIn(tracks: readonly Track[]): Generator<void, Points> {
	const squares = new Map<number, Piece[]>();
	const cuts: Points['cuts'] = new Map();
	const checks: Check[] = [];
	const open = (p: Piece, u: number, ahead: boolean, long: number) => {
		const name = railOf(p.track, p.side);
		const at = p.from + u * p.long;
		// The nose stays; the opening lies on the side where the two tracks come together.
		const cut = ahead ? { from: at, to: at + long } : { from: at - long, to: at };
		const list = cuts.get(name);
		if (list) list.push(cut);
		else cuts.set(name, [cut]);
		checks.push({ track: p.track, side: -p.side as -1 | 1, at });
	};
	const meet = (p: Piece, q: Piece) => {
		const hit = cross(p, q);
		if (!hit) return;
		// The flatter they cross, the longer the way over the gap of 45 mm.
		const long = Math.min(Math.max(0.045 / hit.sine, 0.12), 0.5);
		// Middles of both tracks a metre ahead of the crossing: nearer to each other or farther?
		const ahead = (r: Piece, s: number): Pt => {
			const { at } = beside([r.a, r.b], 0, (-r.side * GAUGE) / 2);
			const [ux, uz] = [(r.b[0] - r.a[0]) / r.long, (r.b[1] - r.a[1]) / r.long];
			return [at[0] + ux * s, at[1] + uz * s];
		};
		const along = (p.b[0] - p.a[0]) * (q.b[0] - q.a[0]) + (p.b[1] - p.a[1]) * (q.b[1] - q.a[1]);
		const same = along > 0 ? 1 : -1;
		const gap = (s: number) => {
			const [m, n] = [ahead(p, hit.u * p.long + s), ahead(q, hit.v * q.long + s * same)];
			return Math.hypot(m[0] - n[0], m[1] - n[1]);
		};
		const closes = gap(1) < gap(-1);
		open(p, hit.u, closes, long);
		open(q, hit.v, closes === same > 0, long);
	};
	for (const [track, { line, from }] of tracks.entries()) {
		if (track % 6 === 5) yield;
		for (const side of [-1, 1] as const)
			for (let i = 1; i < line.length; i++) {
				const [a, b] = [i - 1, i].map((k) => beside(line, k, (side * GAUGE) / 2).at) as [Pt, Pt];
				const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
				if (long < 0.05) continue;
				const own: Piece = { track, side, a, b, from: from[i - 1]!, long };
				const near = new Set<Piece>();
				for (const k of squaresOf(own)) {
					const here = squares.get(k);
					if (!here) squares.set(k, [own]);
					else {
						for (const other of here) if (other.track !== track) near.add(other);
						here.push(own);
					}
				}
				for (const other of near) meet(own, other);
			}
	}
	for (const list of cuts.values()) list.sort((p, q) => p.from - q.from);
	return { cuts, checks };
}

function squaresOf({ a, b }: Piece): number[] {
	const out: number[] = [];
	const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])].map((v) => Math.floor(v / WIDE));
	const [z0, z1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])].map((v) => Math.floor(v / WIDE));
	for (let u = x0!; u <= x1!; u++) for (let v = z0!; v <= z1!; v++) out.push(key(u, v));
	return out;
}
