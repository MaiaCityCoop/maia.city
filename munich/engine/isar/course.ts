// The way of the Isar from where it enters the map in the south to the Ludwigsbrücke, as one smooth
// line down its middle, and past the museum's island down the middle of its small arm. Everything on the walk is told from it: so many metres down the
// river, so many metres to the right of its middle. Right is the bank of Au and Giesing, with the
// lawns; left the bank of the old town, with the street under its trees.
import type { Pt } from '../../city/geo';

/** By eye along the middle of the mapped water, x and z. */
const POINTS: readonly Pt[] = [
	[-1192, 2320],
	[-1138, 2222],
	[-1086, 2132],
	[-1030, 2062],
	[-962, 1972],
	[-890, 1890],
	[-800, 1812],
	[-690, 1732],
	[-566, 1641],
	[-460, 1553],
	[-345, 1470],
	[-250, 1386],
	[-160, 1300],
	[-72, 1222],
	[10, 1163],
	[96, 1106],
	[200, 1050],
	[275, 1030],
	[337, 1012],
	[403, 1012],
	[483, 998],
	[557, 978],
	[623, 945],
	[677, 903],
	[707, 857],
	[743, 803],
	[777, 750],
	[817, 703],
	[852, 652]
];
/** From here on the line goes down the small arm; the big one runs between quays beyond the island,
 * along this line of its own. */
export const ISLE = 1900;
const BIG: readonly Pt[] = [
	[200, 1012],
	[290, 957],
	[400, 878],
	[500, 803],
	[600, 727],
	[690, 652],
	[757, 583]
];
/** Metres of water to each side of that line. */
const BROAD = 27;
/** Metres from one station to the next. */
export const STEP = 2;

/** A place on the line, and the way to its right, one metre long. */
export type Station = { x: number; z: number; rx: number; rz: number };

/** A smooth line through all points. */
function smooth(points: readonly Pt[]): Pt[] {
	const out: Pt[] = [];
	const at = (i: number) => points[Math.min(Math.max(i, 0), points.length - 1)]!;
	for (let i = 0; i + 1 < points.length; i++) {
		const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < 40; k++) {
			const t = k / 40;
			const mix = (n: 0 | 1) =>
				0.5 *
				(2 * b[n] +
					(c[n] - a[n]) * t +
					(2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
					(3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
			out.push([mix(0), mix(1)]);
		}
	}
	out.push(points.at(-1)!);
	return out;
}

function stations(): Station[] {
	const line = smooth(POINTS);
	const even: Pt[] = [];
	let left = 0;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		for (; left < long; left += STEP)
			even.push([a[0] + ((b[0] - a[0]) * left) / long, a[1] + ((b[1] - a[1]) * left) / long]);
		left -= long;
	}
	return even.map(([x, z], i) => {
		const [a, b] = [even[Math.max(i - 3, 0)]!, even[Math.min(i + 3, even.length - 1)]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		return { x, z, rx: -(b[1] - a[1]) / long, rz: (b[0] - a[0]) / long };
	});
}
export const COURSE: readonly Station[] = stations();
/** Metres from the first station to the last. */
export const LONG = (COURSE.length - 1) * STEP;

/** The place `s` metres down the river and `v` metres to the right of its middle. */
export function placeAt(s: number, v: number): Pt {
	const u = Math.min(Math.max(s / STEP, 0), COURSE.length - 1.001);
	const i = Math.floor(u);
	const [a, b, f] = [COURSE[i]!, COURSE[i + 1]!, u - i];
	const mix = (p: number, q: number) => p + (q - p) * f;
	return [mix(a.x, b.x) + mix(a.rx, b.rx) * v, mix(a.z, b.z) + mix(a.rz, b.rz) * v];
}
/** Radians from east to south in which the river runs there. */
export const wayAt = (s: number): number => {
	const { rx, rz } = COURSE[Math.min(Math.max(Math.round(s / STEP), 0), COURSE.length - 1)]!;
	return Math.atan2(-rx, rz);
};

/** Metres down the river and to the right of its middle for any place; null beyond both ends. */
export function onCourse(x: number, z: number, near?: number): [s: number, v: number] | null {
	let best = near ?? -1;
	if (best < 0) {
		let least = Infinity;
		for (let i = 0; i < COURSE.length; i += 8) {
			const d = (COURSE[i]!.x - x) ** 2 + (COURSE[i]!.z - z) ** 2;
			if (d < least) [least, best] = [d, i];
		}
	}
	const off = (i: number) => {
		const p = COURSE[i];
		return p ? (p.x - x) ** 2 + (p.z - z) ** 2 : Infinity;
	};
	while (off(best + 1) < off(best)) best++;
	while (off(best - 1) < off(best)) best--;
	const p = COURSE[best]!;
	const [dx, dz] = [x - p.x, z - p.z];
	const v = dx * p.rx + dz * p.rz;
	const s = best * STEP + dx * p.rz - dz * p.rx;
	return s < 0 || s > LONG ? null : [s, v];
}

/** The nearest water for whoever stands beside it: a place in its middle, and how many metres of
 * land lie between. `rim` is how far the line's own shore is from the line there. */
export function waterFrom(x: number, z: number, s: number, rim: number): [at: Pt, off: number] {
	const mine = placeAt(s, 0);
	let best: [Pt, number] = [mine, Math.hypot(mine[0] - x, mine[1] - z) - rim];
	if (s < ISLE - 60) return best;
	for (let i = 1; i < BIG.length; i++) {
		const [a, b] = [BIG[i - 1]!, BIG[i]!];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
		const f = Math.min(Math.max(t, 0), 1);
		const at: Pt = [a[0] + dx * f, a[1] + dz * f];
		const off = Math.hypot(at[0] - x, at[1] - z) - BROAD;
		if (off < best[1]) best = [at, off];
	}
	return best;
}

/** Metres over the ground from a place to the middle of the river. */
export function away(x: number, z: number): number {
	let best = Infinity;
	for (let i = 0; i < COURSE.length; i += 12)
		best = Math.min(best, Math.hypot(COURSE[i]!.x - x, COURSE[i]!.z - z));
	return best;
}
