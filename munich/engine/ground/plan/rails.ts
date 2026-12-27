// The map draws a tram's curve with a corner every few metres. Rails bend: this rounds each line,
// also across the joint where one piece of track is followed by the next.
import type { Pt } from '../../../city/geo';

const STEP = 2.5;
const key = ([x, z]: Pt) => `${Math.round(x * 20)},${Math.round(z * 20)}`;
const unit = (a: Pt, b: Pt): Pt => {
	const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
};

/** Rounds all lines together; their ends stay where they are. */
export function rounded(lines: readonly Pt[][]): Pt[][] {
	const ends = new Map<string, { line: number; next: Pt }[]>();
	const note = (end: Pt, line: number, next: Pt) => {
		const list = ends.get(key(end));
		if (list) list.push({ line, next });
		else ends.set(key(end), [{ line, next }]);
	};
	lines.forEach((l, i) => {
		note(l[0]!, i, l[1]!);
		note(l.at(-1)!, i, l.at(-2)!);
		// A switch may branch off in the middle of another track.
		for (let k = 1; k < l.length - 1; k++) {
			note(l[k]!, i, l[k - 1]!);
			note(l[k]!, i, l[k + 1]!);
		}
	});
	/** The point the track comes from before it reaches this end, if it goes on without a turn. */
	const before = (end: Pt, line: number, next: Pt): Pt => {
		const ahead = unit(end, next);
		let best: Pt = [2 * end[0] - next[0], 2 * end[1] - next[1]];
		let straight = 0.9;
		for (const other of ends.get(key(end)) ?? []) {
			if (other.line === line) continue;
			const back = unit(other.next, end);
			const same = back[0] * ahead[0] + back[1] * ahead[1];
			if (same > straight) [straight, best] = [same, other.next];
		}
		return best;
	};
	return lines.map((l, i) => {
		const first = before(l[0]!, i, l[1]!);
		const last = before(l.at(-1)!, i, l.at(-2)!);
		return curve([first, ...l, last]);
	});
}

/** Catmull and Rom's curve through every point but the outer two; long legs keep to themselves. */
function curve(points: Pt[]): Pt[] {
	const out: Pt[] = [points[1]!];
	for (let i = 1; i < points.length - 2; i++) {
		const [p0, p1, p2, p3] = points.slice(i - 1, i + 3) as [Pt, Pt, Pt, Pt];
		const long = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
		const [u0, u1, u2] = [unit(p0, p1), unit(p1, p2), unit(p2, p3)];
		const bends = Math.min(u0[0] * u1[0] + u0[1] * u1[1], u1[0] * u2[0] + u1[1] * u2[1]) < 0.9998;
		const n = bends ? Math.max(1, Math.round(long / STEP)) : 1;
		const slope = (a: Pt, b: Pt): Pt => {
			const v = unit([0, 0], [a[0] + b[0], a[1] + b[1]]);
			return [v[0] * long, v[1] * long];
		};
		const [m1, m2] = [slope(u0, u1), slope(u1, u2)];
		for (let k = 1; k <= n; k++) {
			const t = k / n;
			const [t2, t3] = [t * t, t * t * t];
			const at = (c: 0 | 1) =>
				(2 * t3 - 3 * t2 + 1) * p1[c] +
				(t3 - 2 * t2 + t) * m1[c] +
				(3 * t2 - 2 * t3) * p2[c] +
				(t3 - t2) * m2[c];
			out.push([at(0), at(1)]);
		}
	}
	return out;
}
