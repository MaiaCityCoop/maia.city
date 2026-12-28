// The right hand as a shape: the woven skin with its bones, its place in the picture of the skin,
// how thick the flesh behind it is, and ten nails that are plates of their own.
import {
	boneOf,
	halfOf,
	HAND_BONES,
	handToBody,
	handWay,
	type Hold,
	PALM,
	right,
	THUMB
} from '../bones';
import { pause } from '../../../render/queue';
import { Clay, strongest } from '../clay';
import { backAt, outOf, toRoots, toSkin, widthAt } from './flesh';
import {
	add,
	type Finger,
	fromFinger,
	HAND,
	jointsOf,
	longOf,
	onFinger,
	type Spot,
	unit,
	type V3
} from './measure';
import { onSheet } from './sheets';
import { type Net, type Point, type Strip, weaving } from './weave';

/** What the picture of the skin is painted from: a place of the hand, and as its finger sees it. */
export type Brush = {
	hand: number[];
	spot: number[];
	/** 0 for the skin of the palm, 1 for that of the back. */
	back: number[];
};

const soft = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

const spot: Spot = [0, 0, 0];

/** How much a place near the thumb goes with it: 1 on its bones, 0 in the middle of the palm. */
const ofThumb = (across: number, along: number, up: number): number =>
	soft(27, 9, Math.hypot(across, up)) * soft(-56, -26, along);

/**
 * Which skin a place has, from the way it faces: the back of the hand goes on over the ball of the
 * thumb, although that lies lower than the palm. Both sides of a seam get the same answer.
 */
function backOf(p: V3, n: V3, finger: number): number {
	const f = HAND[Math.max(finger, 0)]!;
	const [across, along, up] = onFinger(f, p, spot);
	const own = finger > 0 ? soft(27, 38, along) : ofThumb(across, along, up);
	const [x, y, z] = unit([f.up[0] * own, f.up[1] * own, f.up[2] * own + 1 - own]);
	return soft(-0.35, 0.4, n[0] * x + n[1] * y + n[2] * z);
}

/** How a finger's bones share a place `along` it, times `k`, added to `out`. */
function chain(f: Finger, i: number, along: number, k: number, out: Float64Array, root: number) {
	let rest = 1;
	const joints = jointsOf(f);
	for (let j = joints.length - 1; j >= 0; j--) {
		const r = (j ? 8.5 : 11) * f.thick;
		const s = along - joints[j]!;
		const own = soft(0, r, s);
		out[boneOf(i, j)]! += k * rest * own;
		rest *= 1 - own;
		const half = soft(-r, 0, s);
		out[halfOf(i, j)]! += k * rest * half;
		rest *= 1 - half;
	}
	out[root]! += k * rest;
}

/** Which bones hold a corner of the skin. */
function holdOf(point: Point, out: Float64Array): void {
	out.fill(0);
	if (point.finger >= 0) {
		const f = HAND[point.finger]!;
		onFinger(f, point.p, spot);
		chain(f, point.finger, spot[1], 1, out, point.finger ? 0 : THUMB);
		return;
	}
	const [x, t, z] = onFinger(HAND[0]!, point.p, spot);
	const thumb = ofThumb(x, t, z);
	if (thumb) chain(HAND[0]!, 0, t, thumb, out, THUMB);
	const near = [1, 2, 3, 4].map((i) => {
		const [across, along] = onFinger(HAND[i]!, point.p, spot);
		return [Math.exp(-((across / 6.5) ** 2)), along] as const;
	});
	const all = near.reduce((a, [w]) => a + w, 1e-6);
	near.forEach(([w, along], k) => {
		chain(HAND[k + 1]!, k + 1, along, ((1 - thumb) * w) / all, out, 0);
	});
}

/** Shares of all corners, spread a little so that no crease runs where two bones meet. */
function holds({ points, strips }: Net): Float64Array[] {
	const all = points.map((p) => {
		const w = new Float64Array(HAND_BONES);
		holdOf(p, w);
		return w;
	});
	const near = points.map(() => new Set<number>());
	const tie = (a = -1, b = -1) => {
		if (a < 0 || b < 0 || a === b) return;
		near[a]!.add(b);
		near[b]!.add(a);
	};
	for (const { rows } of strips)
		rows.forEach((row, r) => {
			row.forEach((id, c) => {
				tie(id, row[c - 1]);
				tie(id, rows[r - 1]?.[c]);
			});
		});
	for (let turn = 0; turn < 4; turn++) {
		const before = all.map((w) => w.slice());
		points.forEach((p, i) => {
			if (p.fixed) return;
			for (let b = 0; b < HAND_BONES; b++) {
				let sum = 0;
				for (const k of near[i]!) sum += before[k]![b]!;
				all[i]![b] = before[i]![b]! * 0.5 + (sum / near[i]!.size) * 0.5;
			}
		});
	}
	return all;
}

/** Millimetres of flesh behind a corner: how much light can come through. */
function depthAt(point: Point): number {
	const field = point.finger < 0 ? toRoots : (p: V3) => toSkin(point.finger, p);
	let far = 1;
	for (let i = 0; i < 24; i++) {
		const d = field(add(point.p, point.n, -far));
		if (d > -0.05) break;
		far += Math.max(-d, 0.6);
		if (far > 40) return 40;
	}
	return far;
}

/** Shares along and across a strip by the length of its skin, so no pixel is stretched. */
function measure(points: readonly Point[], { rows }: Strip): [number[], number[]] {
	const gap = (a: number, b: number) => {
		if (a < 0 || b < 0) return 0;
		const [p, q] = [points[a]!.p, points[b]!.p];
		return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
	};
	const steps = (n: number, at: (i: number) => number) => {
		const out = [0];
		for (let i = 1; i < n; i++) out.push(out[i - 1]! + at(i));
		return out.map((v) => v / out[n - 1]!);
	};
	const mean = (list: number[]) => {
		const some = list.filter((v) => v > 0);
		return some.length ? some.reduce((a, b) => a + b, 0) / some.length : 0.1;
	};
	const along = steps(rows.length, (r) => mean(rows[r]!.map((id, c) => gap(id, rows[r - 1]![c]!))));
	const across = steps(rows[0]!.length, (c) => mean(rows.map((row) => gap(row[c]!, row[c - 1]!))));
	return [along, across];
}

/** The wrist gives way over a finger's length: skin near it follows the forearm in part. */
export function withArm(hold: Hold, along: number): Hold {
	const arm = soft(20, -34, along);
	if (arm < 0.004) return hold;
	return [[right('twist'), arm], ...hold.slice(0, 3).map(([b, w]) => [b, w * (1 - arm)] as const)];
}

function* skin(net: Net, clay: Clay, brush: Brush): Generator<void, void> {
	const held = yield* pause(holds(net));
	const deep = yield* pause(net.points.map(depthAt));
	for (const strip of net.strips) {
		const { name, rows } = strip;
		const [along, across] = measure(net.points, strip);
		const finger = HAND.findIndex((f) => name.startsWith(f.name));
		const ids = rows.map((row, r) =>
			row.map((id, c) => {
				if (id < 0) return -1;
				const { p, n } = net.points[id]!;
				brush.hand.push(...p);
				const seen = finger < 0 ? ([0, 0, 0] as Spot) : onFinger(HAND[finger]!, p, spot);
				brush.spot.push(...seen, finger);
				brush.back.push(backOf(p, n, finger));
				return clay.put('skin', {
					p: handToBody(p),
					n: handWay(n),
					uv: onSheet(name, along[r]!, across[c]!),
					hold: finger < 0 ? withArm(strongest(held[id]!, PALM), p[1]) : strongest(held[id]!, PALM),
					deep: deep[id]! / 1000
				});
			})
		);
		clay.grid(ids);
	}
}

/** A nail: how long it is from the skin fold to its white edge, and half its width. */
export const NAILS = HAND.map((f, i) => {
	const end = longOf(f);
	const long = i ? 13.6 * f.thick : 16.5;
	return { from: end - long - 0.6, to: end - 0.1, half: widthAt(i, end - 9) * (i ? 0.77 : 0.8) };
});

/** The plate lies on the finger's back, dives under the skin at three sides and ends free. */
function nail(i: number, clay: Clay, brush: Brush): void {
	const f = HAND[i]!;
	const { from, to, half } = NAILS[i]!;
	const [n, m] = [7, 8];
	const last = jointsOf(f).length - 1;
	const place = (u: number, v: number, lift: number): V3 => {
		const along = from + (to - from) * u;
		// The white edge is an arc: the middle reaches farthest.
		const s = (v - 0.5) * 2;
		const t = along - s * s * 1.7 * u * f.thick + (1 - u) * s * s * 1.4;
		const w = half * (0.93 + 0.07 * Math.sin(Math.PI * Math.min(u * 1.1, 1)));
		const x = s * w;
		const flat = Math.min(t, longOf(f) - 7);
		const back =
			backAt(i, flat) - 0.012 * Math.max(t - flat, 0) ** 2 - 0.05 * Math.max(t - flat, 0);
		const wide = widthAt(i, flat);
		const oval = (1 - (Math.abs(x) / wide) ** 2.35) ** (1 / 2.35);
		const tuck = 0.55 * soft(0.72, 1, Math.abs(s)) + 0.75 * soft(0.16, 0, u);
		return fromFinger(f, x, t, back * oval + 0.36 - tuck + lift);
	};
	const rows = Array.from({ length: m + 1 }, (_, r) =>
		Array.from({ length: n + 1 }, (_, c) => {
			// The last row turns down over the edge and gives the plate its thickness.
			const over = r === m;
			const [u, v] = [Math.min(r / (m - 1), 1), c / n];
			const p = place(u, v, over ? -0.55 : 0);
			const e = 0.02;
			const [a, b] = [place(u + e, v, 0), place(u - e, v, 0)];
			const [d, g] = [place(u, v + e, 0), place(u, v - e, 0)];
			const [ax, ay, az] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
			const [bx, by, bz] = [d[0] - g[0], d[1] - g[1], d[2] - g[2]];
			const nn: V3 = [by * az - bz * ay, bz * ax - bx * az, bx * ay - by * ax];
			const l = Math.hypot(...nn) * Math.sign(nn[0] * f.up[0] + nn[1] * f.up[1] + nn[2] * f.up[2]);
			const up: V3 = [nn[0] / l, nn[1] / l, nn[2] / l];
			brush.hand.push(...p);
			brush.spot.push((v - 0.5) * 2 * half, u, 0, i + 10);
			brush.back.push(1);
			return clay.put('nail', {
				p: handToBody(p),
				n: handWay(over ? unit(add(up, f.way, 1.5)) : up),
				uv: onSheet(`${f.name} nail`, r / m, v),
				hold: [[PALM + boneOf(i, last), 1]],
				deep: 0.004
			});
		})
	);
	clay.grid(rows);
}

/** The right hand, and what its skin is painted from. */
export function* growing(): Generator<void, { clay: Clay; brush: Brush; rim: Rim }> {
	const net = yield* weaving();
	const clay = new Clay();
	const brush: Brush = { hand: [], spot: [], back: [] };
	yield* skin(net, clay, brush);
	for (let i = 0; i < 5; i++) nail(i, clay, brush);
	yield;
	const first = net.strips.find((s) => s.name === 'palm')!.rows[0]!;
	const rim = first.map((id) => ({ p: net.points[id]!.p, n: net.points[id]!.n }));
	return { clay, brush, rim };
}
/** The hand's end at the wrist, where the arm takes over. */
export type Rim = { p: V3; n: V3 }[];
export { outOf };
