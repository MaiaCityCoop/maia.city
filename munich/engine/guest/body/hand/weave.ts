// The net of the hand's skin. Rings run around each finger and lie closer together where it bends;
// around the palm they follow its length, and at its end they open into the four fingers and, on
// the side, into the thumb. Every corner is laid onto the flesh, so the net decides only how the
// skin can bend, never what shape it has.
import { pause } from '../../../render/queue';
import { outOf, toFinger, toRoots, toSkin } from './flesh';
import { add, cross, dot, type Finger, fromFinger, HAND, sub, unit, type V3 } from './measure';

/** Corners around a finger, across the back over one finger, and around the palm. */
export const AROUND = 16;
const EACH = 4;
export const LOOP = 40;
/** Rows along the palm, and where the thumb leaves it: rows and columns of the gap. */
export const ROWS = 13;
const GAP = { row: 3, rows: 5, col: 36, cols: 3 } as const;
/** The palm's first row lies this far before the wrist. */
export const WRIST = -8;

export type Point = {
	p: V3;
	n: V3;
	/** The finger it belongs to, or -1 for the palm. */
	finger: number;
	fixed: boolean;
};
/** A strip of skin as rows of corner numbers. Its picture is one rectangle of the atlas. */
export type Strip = { name: string; rows: number[][] };
export type Net = { points: Point[]; strips: Strip[] };

const turnOf = (k: number) => ((135 - (360 / AROUND) * k) * Math.PI) / 180;

/** From a finger's middle line outward to its skin. */
function reach(i: number, along: number, turn: number, tilt: number): V3 {
	const f = HAND[i]!;
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	let [low, high] = [0, 19];
	const at = (r: number) => fromFinger(f, c * r, along - tilt * s, s * r);
	for (let n = 0; n < 18; n++) {
		const r = (low + high) / 2;
		if (toSkin(i, at(r)) < 0) low = r;
		else high = r;
	}
	return at((low + high) / 2);
}

/** Where the rings of a finger lie, and how far each leans back over the knuckle. */
function ringsOf(f: Finger): [along: number, tilt: number][] {
	const [a, b, c] = f.bones;
	const end = a + b + c;
	const tip: [number, number][] = [
		[end - 7.4, 0],
		[end - 4.4, 0],
		[end - 2, 0]
	];
	if (!c) {
		return [
			[3, 1.5],
			[8, 1],
			[14, 0],
			[a - 9, 0],
			[a - 5, 0],
			[a - 1.5, 0],
			[a + 2, 0],
			[a + 5.5, 0],
			[a + 10, 0],
			[a + 15, 0],
			...tip
		];
	}
	const d = a + b;
	return [
		[21.5, 4.5],
		[27, 1.5],
		...(a > 38 ? [[(27 + a - 8.5) / 2, 0.3] as [number, number]] : []),
		[a - 8.5, 0],
		[a - 5, 0],
		[a - 1.7, 0],
		[a + 1.7, 0],
		[a + 5, 0],
		[a + 9, 0],
		...(b > 22 ? [[(a + 9 + d - 6.5) / 2, 0] as [number, number]] : []),
		[d - 6.5, 0],
		[d - 3.2, 0],
		[d, 0],
		[d + 3.4, 0],
		[d + 7.5, 0],
		[d + 11.5, 0],
		...tip
	];
}

class Weaver {
	readonly points: Point[] = [];
	readonly strips: Strip[] = [];
	/** Neighbours of each corner, for the smoothing. */
	readonly near: Set<number>[] = [];

	put(p: V3, finger: number, fixed: boolean): number {
		this.points.push({ p, n: [0, 0, 1], finger, fixed });
		this.near.push(new Set());
		return this.points.length - 1;
	}

	strip(name: string, rows: number[][]): void {
		this.strips.push({ name, rows });
		const tie = (a: number, b: number) => {
			if (a === b || a < 0 || b < 0) return;
			this.near[a]!.add(b);
			this.near[b]!.add(a);
		};
		for (let r = 0; r < rows.length; r++)
			for (let c = 0; c < rows[r]!.length; c++) {
				if (c) tie(rows[r]![c - 1]!, rows[r]![c]!);
				if (r) tie(rows[r - 1]![c]!, rows[r]![c]!);
			}
	}

	/** Slides the free corners apart evenly while they stay on the skin, a turn at a step. */
	*settle(turns: number): Generator<void, void> {
		const field = (i: number) =>
			this.points[i]!.finger < 0 ? toRoots : (p: V3) => toSkin(this.points[i]!.finger, p);
		for (let t = 0; t < turns; t++) {
			const next = this.points.map((point, i): V3 => {
				if (point.fixed) return point.p;
				let sum: V3 = [0, 0, 0];
				const near = [...this.near[i]!];
				for (const k of near) sum = add(sum, this.points[k]!.p);
				const to = sub([sum[0] / near.length, sum[1] / near.length, sum[2] / near.length], point.p);
				return lay(field(i), add(point.p, to, 0.6), 1);
			});
			next.forEach((p, i) => {
				this.points[i]!.p = p;
			});
			yield;
		}
		this.points.forEach((point, i) => {
			point.p = point.fixed ? point.p : lay(field(i), point.p, 5);
			point.n = outOf(field(i), point.p);
		});
	}
}

/** Brings a point onto a skin along the shortest way. */
function lay(field: (p: V3) => number, from: V3, steps: number): V3 {
	let p = from;
	for (let i = 0; i < steps; i++) {
		const d = field(p);
		if (Math.abs(d) < 0.01) break;
		p = add(p, outOf(field, p), -Math.min(Math.max(d, -4), 4));
	}
	return p;
}

/** Edges of the fingers where the palm ends, from the thumb's side to the other. */
function borders(): number[] {
	const list = HAND.slice(1);
	const mid = list.map((f) => f.base[0] + f.way[0] * 14);
	const out = [mid[0]! - 10];
	for (let i = 1; i < 4; i++) out.push((mid[i - 1]! + mid[i]!) / 2);
	return [...out, mid[3]! + 8.6];
}

/** Corner `j` of the loop around the palm in a row that is `u` of the way to the webs. */
function palmPlace(j: number, u: number): V3 {
	const edge = borders();
	const back = j <= 16;
	const front = j >= 20 && j <= 36;
	const share = back ? j : front ? 36 - j : j < 20 ? 16 : 0;
	const k = Math.min(Math.floor(share / EACH), 3);
	const xEnd = edge[k]! + (edge[k + 1]! - edge[k]!) * ((share - k * EACH) / EACH);
	const f = HAND[k + 1]!;
	// The webs lie farther out on the side of the palm than on the back.
	const tall = back ? 1 : front ? -1 : j < 20 ? 1 - (j - 16) / 2 : -1 + (j - 36) / 2;
	const yEnd = f.base[1] + 12.5 - tall * 4.5;
	const half = 28 * Math.sign(share - 8) * Math.abs((share - 8) / 8) ** 0.85;
	const w = Math.min(Math.max(u, 0), 1);
	const spread = w * w * (3 - 2 * w) * 0.55 + w * 0.45;
	const x = half + (xEnd - half) * spread;
	const deep = back || front ? 1 : Math.abs(tall);
	const side = share === 16 ? 1 : share === 0 ? -1 : 0;
	return [x + side * (1 - deep) * 4, WRIST + (yEnd - WRIST) * u, tall * 13];
}

/** The palm: a tube of rows with a gap for the thumb, and rows of corners down between fingers. */
function palm(w: Weaver): { rows: number[][]; webs: number[][] } {
	const rows = Array.from({ length: ROWS + 1 }, (_, r) =>
		Array.from({ length: LOOP }, (_, j) => {
			const p = palmPlace(j, r / ROWS);
			return r ? w.put(p, -1, false) : w.put(wristAt(p), -1, true);
		})
	);
	for (const row of rows) row.push(row[0]!);
	const inside = (r: number, j: number) =>
		r > GAP.row && r < GAP.row + GAP.rows && j > GAP.col && j < GAP.col + GAP.cols;
	const open = rows.map((row, r) => row.map((id, j) => (inside(r, j) ? -1 : id)));
	w.strip('palm', open);
	const last = rows[ROWS]!;
	const webs = [1, 2, 3].map((k) => {
		const [a, b] = [w.points[last[k * EACH]!]!.p, w.points[last[36 - k * EACH]!]!.p];
		const between = [0.25, 0.5, 0.75].map((t) =>
			w.put(add(add(a, sub(b, a), t), [0, 1, 0], 3), -1, false)
		);
		const column = [last[k * EACH]!, ...between, last[36 - k * EACH]!];
		return column;
	});
	return { rows, webs };
}

/** Rays from the middle of the wrist, so its first row lies in one plane. */
function wristAt(p: V3): V3 {
	const l = Math.hypot(p[0], p[2]);
	let [low, high] = [0, 45];
	for (let n = 0; n < 18; n++) {
		const r = (low + high) / 2;
		if (toRoots([(p[0] / l) * r, WRIST, (p[2] / l) * r]) < 0) low = r;
		else high = r;
	}
	return [(p[0] / l) * low, WRIST, (p[2] / l) * low];
}

/** The loop a finger grows out of, in the order of its rings. */
function rootOf(k: number, rows: number[][], webs: number[][]): number[] {
	const last = rows[ROWS]!;
	const back = [0, 1, 2, 3, 4].map((c) => last[k * EACH + c]!);
	const front = [0, 1, 2, 3, 4].map((c) => last[36 - (k + 1) * EACH + c]!);
	const far = k === 3 ? [17, 18, 19].map((j) => last[j]!) : webs[k]!.slice(1, 4);
	const near = k === 0 ? [37, 38, 39].map((j) => last[j]!) : webs[k - 1]!.slice(1, 4).reverse();
	return [...back, ...far, ...front, ...near];
}

function thumbRoot(rows: number[][]): number[] {
	const { row, rows: n, col, cols } = GAP;
	const out: number[] = [];
	for (let c = 0; c < cols; c++) out.push(rows[row]![col + c]!);
	for (let r = 0; r < n; r++) out.push(rows[row + r]![col + cols]!);
	for (let c = 0; c < cols; c++) out.push(rows[row + n]![col + cols - c]!);
	for (let r = 0; r < n; r++) out.push(rows[row + n - r]![col]!);
	return out;
}

/** Turns a loop so that its corners lie opposite those of the finger's own rings. */
function aligned(w: Weaver, i: number, loop: number[]): number[] {
	const f = HAND[i]!;
	const angle = loop.map((id) => {
		const d = sub(w.points[id]!.p, f.base);
		return Math.atan2(dot(d, f.up), dot(d, f.side));
	});
	let best = loop;
	let least = Infinity;
	for (const way of [1, -1])
		for (let s = 0; s < AROUND; s++) {
			const at = (k: number) => (((s + way * k) % AROUND) + AROUND) % AROUND;
			let off = 0;
			for (let k = 0; k < AROUND; k++) off += 1 - Math.cos(angle[at(k)]! - turnOf(k));
			if (off < least) {
				least = off;
				best = loop.map((_, k) => loop[at(k)]!);
			}
		}
	return best;
}

/** The round end of a finger: four by four cells instead of a point where all lines meet. */
function cap(w: Weaver, i: number, ring: number[]): number[][] {
	const f = HAND[i]!;
	const grid = Array.from({ length: 5 }, () => Array<number>(5).fill(-1));
	const edge: [number, number][] = [];
	for (let c = 0; c < 4; c++) edge.push([0, c]);
	for (let r = 0; r < 4; r++) edge.push([r, 4]);
	for (let c = 4; c > 0; c--) edge.push([4, c]);
	for (let r = 4; r > 0; r--) edge.push([r, 0]);
	edge.forEach(([r, c], k) => {
		grid[r]![c] = ring[k]!;
	});
	const at = (r: number, c: number) => w.points[grid[r]![c]!]!.p;
	const mix = (a: V3, b: V3, t: number) => add(a, sub(b, a), t);
	for (let r = 1; r < 4; r++)
		for (let c = 1; c < 4; c++) {
			const across = mix(at(r, 0), at(r, 4), c / 4);
			const down = mix(at(0, c), at(4, c), r / 4);
			const p = add(mix(across, down, 0.5), f.way, 2);
			grid[r]![c] = w.put(
				lay((q) => toFinger(i, q), p, 6),
				i,
				true
			);
		}
	return grid;
}

function grow(w: Weaver, i: number, root: number[]): void {
	const f = HAND[i]!;
	const loop = aligned(w, i, root);
	const rings = ringsOf(f).map(([along, tilt]) =>
		Array.from({ length: AROUND }, (_, k) => w.put(reach(i, along, turnOf(k), tilt), i, true))
	);
	const between: number[][] = [];
	// The thumb's root is wide: a few loose rows lead over to its first ring.
	if (!i)
		for (const t of [0.3, 0.62])
			between.push(
				loop.map((id, k) => {
					const [a, b] = [w.points[id]!.p, w.points[rings[0]![k]!]!.p];
					return w.put(add(a, sub(b, a), t), -1, false);
				})
			);
	const all = [loop, ...between, ...rings];
	w.strip(
		f.name,
		all.map((r) => [...r, r[0]!])
	);
	w.strip(`${f.name} tip`, cap(w, i, rings[rings.length - 1]!));
}

/** All triangles of the net, as the clay will lay them. */
function cells(w: Weaver): [number, number, number, number][] {
	return w.strips.flatMap(({ rows }) =>
		rows.slice(1).flatMap((row, r) =>
			row.slice(1).flatMap((d, c): [number, number, number, number][] => {
				const [a, b, e] = [rows[r]![c]!, rows[r]![c + 1]!, row[c]!];
				return Math.min(a, b, d, e) < 0 ? [] : [[a, b, d, e]];
			})
		)
	);
}

/**
 * Deep between two fingers their skins meet and a cell may fold over. Those few corners let go of
 * the flesh and stretch between their neighbours, as a web does.
 */
function* mend(w: Weaver): Generator<void, void> {
	const all = cells(w);
	const { points, near } = w;
	const wayOf = (a: number, b: number, c: number) =>
		cross(sub(points[b]!.p, points[a]!.p), sub(points[c]!.p, points[a]!.p));
	for (let turn = 0; turn < 24; turn++) {
		const bad = new Set<number>();
		for (const [a, b, d, e] of all) {
			const ways = [wayOf(a, b, d), wayOf(a, d, e), wayOf(a, b, e), wayOf(b, d, e)].map(unit);
			const out = unit(add(add(points[a]!.n, points[b]!.n), add(points[d]!.n, points[e]!.n)));
			const sign = ways.reduce((s, n) => s + dot(n, out), 0) < 0 ? -1 : 1;
			if (ways.some((n) => dot(n, out) * sign < 0.45)) for (const i of [a, b, d, e]) bad.add(i);
		}
		if (!bad.size) return;
		for (const i of bad) {
			let [sum, n]: [V3, V3] = [[0, 0, 0], points[i]!.n];
			for (const k of near[i]!) {
				sum = add(sum, points[k]!.p);
				n = add(n, points[k]!.n, 0.25);
			}
			const k = 1 / near[i]!.size;
			points[i]!.p = add(
				points[i]!.p,
				sub([sum[0] * k, sum[1] * k, sum[2] * k], points[i]!.p),
				0.5
			);
			points[i]!.n = unit(n);
		}
		yield;
	}
}

/** A finger at a step: all of it takes most of a second on a phone. */
export function* weaving(): Generator<void, Net> {
	const w = new Weaver();
	const { rows, webs } = yield* pause(palm(w));
	for (let k = 0; k < 4; k++) yield* pause(grow(w, k + 1, rootOf(k, rows, webs)));
	yield* pause(grow(w, 0, thumbRoot(rows)));
	yield* w.settle(14);
	yield* mend(w);
	return { points: w.points, strips: w.strips };
}
