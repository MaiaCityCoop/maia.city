// The flesh of a hand as one function of space: how far a point is from its skin, negative inside.
// Fingers and palm are swept ovals whose width, back and pad are given at a few places along them;
// where two of them meet they melt into each other, which makes the webs and the ball of the thumb.
import { type Finger, HAND, type Spot, onFinger, sub, type V3 } from './measure';

/** Along, half width, height of the back, depth of the pad. */
type Cut = readonly [number, number, number, number];

/** A smooth curve through the cuts; outside of them the ends go on. */
function through(cuts: readonly Cut[], t: number, k: 1 | 2 | 3): number {
	const n = cuts.length;
	if (t <= cuts[0]![0]) return cuts[0]![k];
	if (t >= cuts[n - 1]![0]) return cuts[n - 1]![k];
	let i = 0;
	while (cuts[i + 1]![0] < t) i++;
	const at = (j: number) => cuts[Math.min(Math.max(j, 0), n - 1)]!;
	const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
	const h = c[0] - b[0];
	const u = (t - b[0]) / h;
	const slope = (p: Cut, q: Cut) => (q[k] - p[k]) / Math.max(q[0] - p[0], 1e-6);
	const [m0, m1] = [slope(a, c) * h, slope(b, d) * h];
	const [u2, u3] = [u * u, u * u * u];
	return (
		(2 * u3 - 3 * u2 + 1) * b[k] +
		(u3 - 2 * u2 + u) * m0 +
		(3 * u2 - 2 * u3) * c[k] +
		(u3 - u2) * m1
	);
}

/** From here to the tip a finger is one round end. */
const ROUND = 8.5;

/** A finger's outline for a thickness of 1, from inside the palm to where the round end begins. */
function cutsOf(f: Finger): Cut[] {
	const [a, b, c] = f.bones;
	const k = f.thick;
	const list: Cut[] =
		f.name === 'thumb'
			? [
					[-46, 11, 8, 11],
					[-26, 11.5, 9, 12.5],
					[-10, 10.6, 9.2, 11.4],
					[0, 10.8, 10, 10],
					[a * 0.45, 8.7, 7.5, 8.7],
					[a - 5, 9.2, 7.7, 8.2],
					[a, 9.8, 8, 7.8],
					[a + 6, 9.9, 7, 8.6],
					[a + 14, 10.1, 5.5, 9.1],
					[a + b - ROUND, 8.9, 4.1, 7.6]
				]
			: [
					[-24, 9.5, 7.5, 9.5],
					[-8, 10, 10.2, 10.5],
					[0, 10.3, 11.6, 11],
					[9, 10.2, 9.6, 11.4],
					[a * 0.5, 9.7, 7.9, 10.6],
					[a - 9, 9.5, 7.7, 9],
					[a, 10.1, 8.7, 8.1],
					[a + 7, 9.3, 7.4, 8.7],
					[a + b * 0.55, 8.9, 6.9, 8.9],
					[a + b, 8.9, 7.1, 7.5],
					[a + b + 5, 8.6, 6.5, 8],
					[a + b + 11, 8.5, 5.5, 8.4],
					[a + b + c - ROUND, 7.8, 4.4, 7.6]
				];
	return list.map(([t, w, up, lo]): Cut => [t, w * k, up * k, lo * k]);
}

const CUTS = HAND.map(cutsOf);
const oval = (x: number, y: number, n: number) => (Math.abs(x) ** n + Math.abs(y) ** n) ** (1 / n);

/** Height of a finger's back over its middle line, for whoever lays a nail on it. */
export const backAt = (i: number, along: number): number => through(CUTS[i]!, along, 2);
export const widthAt = (i: number, along: number): number => through(CUTS[i]!, along, 1);

const spot: Spot = [0, 0, 0];
/** Distance to one finger alone. */
export function toFinger(i: number, p: V3): number {
	const f = HAND[i]!;
	const cuts = CUTS[i]!;
	const [x, t, z] = onFinger(f, p, spot);
	const end = cuts[cuts.length - 1]![0];
	// Far away nobody asks how far exactly.
	if (x * x + z * z > 900 || t < -75 || t > end + 24) return 14;
	const w = through(cuts, t, 1);
	const h = through(cuts, t, z > 0 ? 2 : 3);
	let r = oval(x / w, z / h, z > 0 ? 2.35 : 2.15);
	if (t > end) r = oval(r, (t - end) / ROUND, 2.25);
	else if (t < cuts[0]![0]) r = oval(r, (t - cuts[0]![0]) / 10, 2);
	return (r - 1) * Math.min(w, h, t > end ? ROUND : 99);
}

/** Where the first joints lie across the palm: the line the palm's end follows. */
export function knuckleLine(x: number): number {
	const list = HAND.slice(1);
	if (x <= list[0]!.base[0]) return list[0]!.base[1] + (x - list[0]!.base[0]) * 0.35;
	for (let i = 1; i < list.length; i++) {
		const [a, b] = [list[i - 1]!.base, list[i]!.base];
		if (x <= b[0]) {
			const u = (x - a[0]) / (b[0] - a[0]);
			return a[1] + (b[1] - a[1]) * u;
		}
	}
	return list[3]!.base[1] - (x - list[3]!.base[0]) * 0.75;
}

/** The slab of the palm: along from the wrist, middle, half width, back, pad. */
const PALM: readonly Cut[] = [
	[-70, 30, 20, 22],
	[-28, 28, 18.5, 18.5],
	[-6, 27.5, 17, 17],
	[10, 30, 16, 18.5],
	[34, 35.5, 14.8, 17],
	[60, 38, 14, 13.5],
	[80, 38.5, 13.5, 13]
];
const MIDDLE: readonly Cut[] = [
	[-70, 0, 0, 0],
	[0, 0.5, 0, 0],
	[20, 3.5, 0, 0],
	[50, 5.5, 0, 0],
	[80, 5, 0, 0]
];
/** How far beyond the first joints the webs reach. */
const WEB = 19;

/** The back of the hand is an arch across, highest over the middle finger. */
const arch = (x: number) => -0.0042 * (x + 2) * (x + 2);

function toPalm(p: V3): number {
	const [x, y, z] = p;
	// The end follows the knuckles; before it the palm counts from the wrist.
	const far = y - knuckleLine(x);
	const t = Math.min(y, 80);
	const w = through(PALM, t, 1);
	const rise = z - arch(x) * Math.min(Math.max(y / 60, 0), 1);
	// Towards the webs the back slopes down to the palm's side.
	const over = Math.min(Math.max((far + 2) / WEB, 0), 1.2);
	const up = through(PALM, t, 2) - over * 11.5;
	const lo = through(PALM, t, 3) - over * 3.2;
	const mid = (up - lo) / 2;
	const h = Math.max((up + lo) / 2, 2);
	let r = oval((x - through(MIDDLE, t, 1)) / w, (rise - mid) / h, 2.7);
	const past = far - (WEB - 7);
	if (past > 0) r = oval(r, past / 7, 2.2);
	return (r - 1) * h;
}

function toEgg(p: V3, at: V3, way: V3, long: number, wide: number, flat: number, up: V3): number {
	const d = sub(p, at);
	const along = d[0] * way[0] + d[1] * way[1] + d[2] * way[2];
	const high = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
	const rest = Math.sqrt(Math.max(d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - along ** 2 - high ** 2, 0));
	const r = Math.hypot(along / long, rest / wide, high / flat);
	return (r - 1) * Math.min(long, wide, flat);
}

/** Distance to a triangle in space: the skin stretched between thumb and first finger. */
function toSheet(p: V3, a: V3, b: V3, c: V3): number {
	const [ba, cb, ac] = [sub(b, a), sub(c, b), sub(a, c)];
	const [pa, pb, pc] = [sub(p, a), sub(p, b), sub(p, c)];
	const n: V3 = [
		ba[1] * ac[2] - ba[2] * ac[1],
		ba[2] * ac[0] - ba[0] * ac[2],
		ba[0] * ac[1] - ba[1] * ac[0]
	];
	const side = (e: V3, q: V3) =>
		(e[1] * n[2] - e[2] * n[1]) * q[0] +
		(e[2] * n[0] - e[0] * n[2]) * q[1] +
		(e[0] * n[1] - e[1] * n[0]) * q[2];
	const inside = side(ba, pa) >= 0 && side(cb, pb) >= 0 && side(ac, pc) >= 0;
	const outside = side(ba, pa) <= 0 && side(cb, pb) <= 0 && side(ac, pc) <= 0;
	if (inside || outside)
		return Math.abs(n[0] * pa[0] + n[1] * pa[1] + n[2] * pa[2]) / Math.hypot(n[0], n[1], n[2]);
	const edge = (e: V3, q: V3) => {
		const u = Math.min(
			Math.max((e[0] * q[0] + e[1] * q[1] + e[2] * q[2]) / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2), 0),
			1
		);
		return Math.hypot(q[0] - e[0] * u, q[1] - e[1] * u, q[2] - e[2] * u);
	};
	return Math.min(edge(ba, pa), edge(cb, pb), edge(ac, pc));
}

/** Two bodies that melt into each other over `k` millimetres. */
const melt = (a: number, b: number, k: number) => {
	const h = Math.max(k - Math.abs(a - b), 0) / k;
	return Math.min(a, b) - h * h * k * 0.25;
};
/** Takes a body away softly. */
const carve = (a: number, b: number, k: number) => -melt(-a, b, k);

const THUMB = HAND[0]!;
const UP: V3 = [0, 0, 1];

/** Everything but the fingers beyond their webs. */
export function toHand(p: V3): number {
	let d = toPalm(p);
	// The ball of the thumb, the edge of the hand, and the hollow between them.
	d = melt(d, toEgg(p, [-22, 36, -13], THUMB.way, 29, 16, 13.5, [-0.35, -0.1, -0.93]), 11);
	d = melt(d, toEgg(p, [30, 32, -9.5], [0.1, 0.995, 0], 33, 12.5, 12, UP), 10);
	d = carve(d, toEgg(p, [6, 55, -43], [-0.25, 0.97, 0], 36, 17, 32, UP), 9);
	d = melt(d, toSheet(p, [-14, 40, -5], [-41, 55, -18], [-27, 88, -2]) - 5.2, 12);
	// The end of the ulna on the back of the wrist.
	d = melt(d, toEgg(p, [21, -20, 10], [0, 1, 0], 11, 8, 8.5, UP), 8);
	return d;
}

/** The hand with one of its fingers. `i` 0 is the thumb; its bone lies deep in the palm. */
export function toSkin(i: number, p: V3): number {
	return melt(toHand(p), toFinger(i, p), i ? 6 : 10);
}

/** The palm with all fingers' roots, for its own skin. */
export function toRoots(p: V3): number {
	let d = toHand(p);
	for (let i = 0; i < 5; i++) d = melt(d, toFinger(i, p), i ? 6 : 10);
	return d;
}

/** The way out of the skin at a point. */
export function outOf(field: (p: V3) => number, p: V3, h = 0.25): V3 {
	const [x, y, z] = p;
	const gx = field([x + h, y, z]) - field([x - h, y, z]);
	const gy = field([x, y + h, z]) - field([x, y - h, z]);
	const gz = field([x, y, z + h]) - field([x, y, z - h]);
	const l = Math.hypot(gx, gy, gz) || 1;
	return [gx / l, gy / l, gz / l];
}
