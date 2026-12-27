// Small sums on polylines in the ground plane, shared by the road graph and the tram tracks.
import type { Pt } from '../../../city/geo';

export const dist = (a: Pt, b: Pt) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);

export function lengthOf(line: readonly Pt[]): number {
	let sum = 0;
	for (let i = 1; i < line.length; i++) sum += dist(line[i - 1]!, line[i]!);
	return sum;
}

/** The point at a distance along a line, and the direction of travel there. */
export function pointAt(line: readonly Pt[], at: number): { p: Pt; dir: Pt } {
	let left = Math.max(at, 0);
	for (let i = 1; i < line.length; i++) {
		const a = line[i - 1]!;
		const b = line[i]!;
		const d = dist(a, b);
		if ((left <= d || i === line.length - 1) && d > 0) {
			const t = Math.min(left / d, 1);
			return {
				p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
				dir: [(b[0] - a[0]) / d, (b[1] - a[1]) / d]
			};
		}
		left -= d;
	}
	return { p: line[0]!, dir: [0, -1] };
}

export function cut(line: readonly Pt[], from: number, to: number): Pt[] {
	const out: Pt[] = [pointAt(line, from).p];
	let at = 0;
	for (let i = 1; i < line.length; i++) {
		at += dist(line[i - 1]!, line[i]!);
		if (at > from + 0.01 && at < to - 0.01) out.push(line[i]!);
	}
	out.push(pointAt(line, to).p);
	return out;
}

/** Even points about `step` apart, both ends kept. */
export function even(line: readonly Pt[], step: number): Pt[] {
	const total = lengthOf(line);
	const n = Math.max(1, Math.round(total / step));
	const out: Pt[] = [];
	let i = 1;
	let start = 0;
	for (let k = 0; k <= n; k++) {
		const at = (k / n) * total;
		while (i < line.length - 1 && start + dist(line[i - 1]!, line[i]!) < at) {
			start += dist(line[i - 1]!, line[i]!);
			i++;
		}
		const a = line[i - 1]!;
		const b = line[i]!;
		const t = Math.min(Math.max((at - start) / (dist(a, b) || 1), 0), 1);
		out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
	}
	return out;
}

/** Rounds the corners of a mapped line: a wheel follows a curve, not a list of points. */
export function smooth(line: readonly Pt[], step = 2, rounds = 3): Pt[] {
	let now = even(line, step);
	for (let r = 0; r < rounds; r++)
		now = now.map((p, i) => {
			const a = now[i - 1];
			const b = now[i + 1];
			if (!a || !b) return p;
			return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
		});
	return now;
}

/** The line moved to its right by `by` metres, seen in its own direction. */
export function aside(line: readonly Pt[], by: number): Pt[] {
	return line.map((p, i) => {
		const a = line[Math.max(i - 1, 0)]!;
		const b = line[Math.min(i + 1, line.length - 1)]!;
		const d = dist(a, b) || 1;
		// x runs east and z south, so right of a heading (dx, dz) is (-dz, dx).
		return [p[0] - ((b[1] - a[1]) / d) * by, p[1] + ((b[0] - a[0]) / d) * by];
	});
}

export const reversed = (line: readonly Pt[]): Pt[] => [...line].reverse();

/** The signed turn from one direction to another in radians: positive turns right. */
export const turn = (a: Pt, b: Pt) =>
	Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);

/** Distance from a point to a line, and how far along the line that is. */
export function nearest(line: readonly Pt[], p: Pt): { d: number; at: number } {
	let [best, at, start] = [Infinity, 0, 0];
	for (let i = 1; i < line.length; i++) {
		const [ax, az] = line[i - 1]!;
		const [bx, bz] = line[i]!;
		const dx = bx - ax;
		const dz = bz - az;
		const l2 = dx * dx + dz * dz || 1e-9;
		const t = Math.min(Math.max(((p[0] - ax) * dx + (p[1] - az) * dz) / l2, 0), 1);
		const x = p[0] - ax - dx * t;
		const z = p[1] - az - dz * t;
		const l = Math.sqrt(l2);
		if (x * x + z * z < best) {
			best = x * x + z * z;
			at = start + l * t;
		}
		start += l;
	}
	return { d: Math.sqrt(best), at };
}

/** A curve from one place and direction to another, as a car swings through a junction. */
export function swing(a: Pt, da: Pt, b: Pt, db: Pt): Pt[] {
	const d = dist(a, b);
	const bend = Math.abs(turn(da, db));
	// A quarter circle needs 0.55 of its radius, which is 0.39 of the chord; a straight a third.
	const reach = d * (0.34 + 0.05 * Math.min(bend / 1.57, 1.5));
	const p1: Pt = [a[0] + da[0] * reach, a[1] + da[1] * reach];
	const p2: Pt = [b[0] - db[0] * reach, b[1] - db[1] * reach];
	const n = Math.max(4, Math.ceil(d));
	return Array.from({ length: n + 1 }, (_, i): Pt => {
		const t = i / n;
		const u = 1 - t;
		const [w0, w1, w2, w3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
		return [
			a[0] * w0 + p1[0] * w1 + p2[0] * w2 + b[0] * w3,
			a[1] * w0 + p1[1] * w1 + p2[1] * w2 + b[1] * w3
		];
	});
}
