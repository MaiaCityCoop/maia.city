// The tram's tracks as a network with a direction. The map draws every track the way it is used,
// which the gate checks: trams keep right, their twin is on the left.
import type { Pt } from '../../../../city/geo';
import { WORLD } from '../../../../city/geo';
import { made, pause } from '../../../render/queue';
import { cut, dist, lengthOf, nearest, pointAt, turn } from '../line';
import { keyOf, type Street } from '../streets';

/** Tracks are followed this far beyond the edge of the world, so trams leave it before they end. */
const BEYOND = 2200;
/** The sharpest set of points a wheel can take, in radians. */
const POINTS = 0.8;

export type Piece = {
	id: number;
	line: Pt[];
	length: number;
	from: string;
	to: string;
	next: Piece[];
};
/** A place on the network: metres from the start of a piece. */
export type On = { piece: Piece; at: number };

const inside = ([x, z]: Pt) =>
	x > WORLD.minX - BEYOND &&
	x < WORLD.maxX + BEYOND &&
	z > WORLD.minZ - BEYOND &&
	z < WORLD.maxZ + BEYOND;

/** The parts of a line that lie inside, each with the first point beyond. */
function kept(line: Pt[]): Pt[][] {
	const out: Pt[][] = [];
	let now: Pt[] = [];
	for (const p of line) {
		now.push(p);
		if (inside(p)) continue;
		if (now.length > 1) out.push(now);
		now = [p];
	}
	return [...out, now].filter((l) => l.length > 1);
}

/** The mapped tracks, cut at every place where two of them meet. */
export function pieces(streets: Street[]): Pt[][] {
	const lines = streets.filter((s) => s.kind === 'rail-tram').flatMap((s) => kept(s.line));
	const uses = new Map<string, number>();
	for (const l of lines) for (const p of l) uses.set(keyOf(p), (uses.get(keyOf(p)) ?? 0) + 1);
	return lines.flatMap((line) => {
		const out: Pt[][] = [];
		let now: Pt[] = [line[0]!];
		for (const p of line.slice(1)) {
			now.push(p);
			if (uses.get(keyOf(p))! > 1 || p === line.at(-1)) {
				if (lengthOf(now) > 0.1) out.push(now);
				now = [p];
			}
		}
		return out;
	});
}

const straightOn = (a: Pt[], b: Pt[]) =>
	Math.abs(turn(pointAt(a, lengthOf(a) - 0.5).dir, pointAt(b, 0.5).dir)) < POINTS;

const CELL = 30;
/** All pieces, which one follows which, and which lie near a place. */
export class Net {
	readonly list: Piece[];
	private readonly cells = new Map<string, Set<Piece>>();
	/** For every piece what it lies in: least x and z, greatest x and z. */
	private readonly boxes: [number, number, number, number][];

	/** `slowly`: whoever makes it joins the pieces step by step. */
	constructor(streets: Street[], slowly = false) {
		this.list = pieces(streets).map((line, id) => ({
			id,
			line,
			length: lengthOf(line),
			from: keyOf(line[0]!),
			to: keyOf(line.at(-1)!),
			next: []
		}));
		this.boxes = this.list.map(({ line }) => {
			const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
			for (const [x, z] of line) {
				box[0] = Math.min(box[0], x);
				box[1] = Math.min(box[1], z);
				box[2] = Math.max(box[2], x);
				box[3] = Math.max(box[3], z);
			}
			return box;
		});
		if (!slowly) made(this.join());
	}

	static *of(streets: Street[]): Generator<void, Net> {
		const net = yield* pause(new Net(streets, true));
		yield* net.join();
		return net;
	}

	/** Which piece follows which, and where each of them lies. */
	private *join(): Generator<void, void> {
		const starts = new Map<string, Piece[]>();
		for (const p of this.list) starts.set(p.from, [...(starts.get(p.from) ?? []), p]);
		for (const a of this.list) {
			if (a.id % 64 === 63) yield;
			a.next = (starts.get(a.to) ?? []).filter((b) => a !== b && straightOn(a.line, b.line));
			for (let i = 1; i < a.line.length; i++) this.enter(a, a.line[i - 1]!, a.line[i]!);
		}
	}

	private enter(piece: Piece, a: Pt, b: Pt): void {
		const n = Math.max(1, Math.ceil(dist(a, b) / (CELL / 2)));
		for (let k = 0; k <= n; k++) {
			const x = Math.floor((a[0] + ((b[0] - a[0]) * k) / n) / CELL);
			const z = Math.floor((a[1] + ((b[1] - a[1]) * k) / n) / CELL);
			const key = `${x},${z}`;
			const cell = this.cells.get(key);
			if (cell) cell.add(piece);
			else this.cells.set(key, new Set([piece]));
		}
	}

	/** Places on tracks closer than `r` to a point that lead the way `dir`, the nearest first. */
	around(p: Pt, dir: Pt, r: number): (On & { d: number })[] {
		const [i, j] = [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)];
		const seen = new Set<Piece>();
		for (let a = i - 1; a <= i + 1; a++)
			for (let b = j - 1; b <= j + 1; b++)
				for (const q of this.cells.get(`${a},${b}`) ?? []) {
					const box = this.boxes[q.id]!;
					if (p[0] < box[0] - r || p[1] < box[1] - r) continue;
					if (p[0] < box[2] + r && p[1] < box[3] + r) seen.add(q);
				}
		return [...seen]
			.map((piece) => ({ piece, ...nearest(piece.line, p) }))
			.filter((n) => n.d < r)
			.filter((n) => {
				const on = pointAt(n.piece.line, n.at).dir;
				return on[0] * dir[0] + on[1] * dir[1] > 0.3;
			})
			.sort((a, b) => a.d - b.d);
	}

	/** The shortest way from one place to others, no longer than `most`; a way for each one found. */
	reach(from: On, to: On[], most: number): (Piece[] | null)[] {
		const cost = new Map<Piece, number>([[from.piece, -from.at]]);
		const before = new Map<Piece, Piece>();
		const open = new Set([from.piece]);
		const done = new Set<Piece>();
		const want = new Set(to.map((t) => t.piece));
		while (open.size && want.size) {
			let now: Piece | null = null;
			for (const p of open) if (!now || cost.get(p)! < cost.get(now)!) now = p;
			open.delete(now!);
			done.add(now!);
			want.delete(now!);
			const end = cost.get(now!)! + now!.length;
			if (end > most) continue;
			for (const n of now!.next)
				if (!done.has(n) && end < (cost.get(n) ?? Infinity)) {
					cost.set(n, end);
					before.set(n, now!);
					open.add(n);
				}
		}
		return to.map((t) => {
			if (t.piece === from.piece) return t.at >= from.at - 0.5 ? [t.piece] : null;
			if (!done.has(t.piece) || cost.get(t.piece)! + t.at > most) return null;
			const way = [t.piece];
			while (way[0] !== from.piece) way.unshift(before.get(way[0]!)!);
			return way;
		});
	}
}

/** The line along a list of pieces, from a place on the first to a place on the last. */
export function lineOf(way: Piece[], from: number, to: number): Pt[] {
	const line = way.flatMap((q, i) => (i ? q.line.slice(1) : q.line));
	const ahead = way.slice(0, -1).reduce((n, q) => n + q.length, 0);
	return cut(line, from, Math.max(ahead + to, from + 0.1));
}
