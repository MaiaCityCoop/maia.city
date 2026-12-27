// The map's ground is laid in triangles as long as a street. Where a bank has been heaped up for a
// bridge (city/height.ts) they would cut through it or lie high over it, so there, and only there,
// they are cut smaller. Every edge is cut or not by its own two ends, so neighbours always agree.
import { BANKED } from '../../../city/height';
import type { Arrays } from '../../../city/pack';

/** The longest edge that stays, in metres. */
const LONG = 7;
const [PIECE, CELL, FULL] = [9, 5, 65535];

/** Whether the edge between two places is cut in its middle: it is long and crosses a bank. */
function cut(ax: number, az: number, bx: number, bz: number): boolean {
	const [dx, dz] = [bx - ax, bz - az];
	const long = Math.hypot(dx, dz);
	if (long <= LONG) return false;
	return BANKED.some((it) => {
		const t = ((it.x - ax) * dx + (it.z - az) * dz) / (long * long);
		const near = Math.min(Math.max(t, 0), 1);
		return Math.hypot(ax + dx * near - it.x, az + dz * near - it.z) < it.reach;
	});
}
const touches = (x0: number, z0: number, size: number): boolean =>
	BANKED.some(
		(it) =>
			it.x > x0 - it.reach &&
			it.x < x0 + size + it.reach &&
			it.z > z0 - it.reach &&
			it.z < z0 + size + it.reach
	);

function joined<T extends Uint8Array | Uint16Array | Uint32Array>(old: T, more: number[]): T {
	const all = new (old.constructor as new (n: number) => T)(old.length + more.length);
	all.set(old);
	all.set(more, old.length);
	return all;
}

/** One piece's corners and triangles, which grow while it is cut. */
class Piece {
	readonly xz: number[];
	readonly lift: number[];
	readonly index: number[] = [];
	readonly turn: number[] = [];
	private readonly middles = new Map<number, number>();

	constructor(
		private readonly x0: number,
		private readonly z0: number,
		private readonly size: number,
		xz: ArrayLike<number>,
		lift: ArrayLike<number>
	) {
		this.xz = Array.from(xz);
		this.lift = Array.from(lift);
	}
	private at(v: number): [number, number] {
		const { x0, z0, size, xz } = this;
		return [x0 + (xz[v * 2]! / FULL) * size, z0 + (xz[v * 2 + 1]! / FULL) * size];
	}
	private middle(a: number, b: number): number {
		const key = Math.min(a, b) * 2 ** 24 + Math.max(a, b);
		let m = this.middles.get(key);
		if (m === undefined) {
			const { xz, lift } = this;
			m = lift.length;
			for (const k of [0, 1]) xz.push(Math.round((xz[a * 2 + k]! + xz[b * 2 + k]!) / 2));
			lift.push(Math.round((lift[a]! + lift[b]!) / 2));
			this.middles.set(key, m);
		}
		return m;
	}
	add(a: number, b: number, c: number, turn: number): void {
		const ends = [
			[a, b, c],
			[b, c, a],
			[c, a, b]
		] as const;
		let [best, long] = [-1, 0];
		ends.forEach(([p, q], k) => {
			const [s, t] = [this.at(p), this.at(q)];
			const far = Math.hypot(t[0] - s[0], t[1] - s[1]);
			if (far > long && cut(...s, ...t)) [best, long] = [k, far];
		});
		if (best < 0) {
			this.index.push(a, b, c);
			this.turn.push(turn);
			return;
		}
		const [p, q, r] = ends[best]!;
		const m = this.middle(p, q);
		this.add(p, m, r, turn);
		this.add(m, q, r, turn);
	}
}

function finerPieces(ground: Arrays): Arrays {
	const pieces = (ground.pieces as Int32Array).slice();
	const [xz, lift] = [ground.xz as Uint16Array, ground.lift as Uint8Array];
	const [index, turn] = [ground.index as Uint32Array, ground.turn as Uint8Array];
	const more = {
		xz: [] as number[],
		lift: [] as number[],
		index: [] as number[],
		turn: [] as number[]
	};
	for (let p = 0; p < pieces.length; p += PIECE) {
		if (!touches(pieces[p + 2]!, pieces[p + 3]!, pieces[p + 4]!)) continue;
		const [x0, z0, size, v0, many, i0, n] = pieces.subarray(p + 2, p + PIECE) as unknown as [
			...[number, number, number, number, number, number, number]
		];
		const ends = [v0 * 2, (v0 + many) * 2] as const;
		const piece = new Piece(x0, z0, size, xz.subarray(...ends), lift.subarray(v0, v0 + many));
		for (let k = i0; k < i0 + n; k += 3)
			piece.add(index[k]!, index[k + 1]!, index[k + 2]!, turn[k / 3]!);
		if (piece.index.length === n) continue;
		const [v1, i1] = [lift.length + more.lift.length, index.length + more.index.length];
		pieces.set([v1, piece.lift.length, i1, piece.index.length], p + 5);
		for (const name of ['xz', 'lift', 'index', 'turn'] as const)
			for (const value of piece[name]) more[name].push(value);
	}
	return {
		...{ ...ground, pieces, xz: joined(xz, more.xz), lift: joined(lift, more.lift) },
		...{ index: joined(index, more.index), turn: joined(turn, more.turn) }
	};
}

/** The upright faces at kerbs and rims, cut at the same places as the ground beside them. */
function finerSteps(ground: Arrays): Arrays {
	const cells = (ground.stepCells as Int32Array).slice();
	const [xz, lift] = [ground.stepXZ as Uint16Array, ground.stepLift as Uint8Array];
	const more = { xz: [] as number[], lift: [] as number[] };
	for (let c = 0; c < cells.length; c += CELL) {
		const [x0, z0, size, first, many] = cells.subarray(c, c + CELL) as unknown as [
			...[number, number, number, number, number]
		];
		if (!touches(x0, z0, size)) continue;
		const at = xz.length + more.xz.length;
		const place = (q: readonly number[]) =>
			[x0 + (q[0]! / FULL) * size, z0 + (q[1]! / FULL) * size] as const;
		const add = (a: number[], b: number[], low: number, ha: number, hb: number, kind: number) => {
			if (!cut(...place(a), ...place(b))) {
				more.xz.push(...a, ...b);
				more.lift.push(low, ha, hb, kind);
				return;
			}
			const m = [0, 1].map((k) => Math.round((a[k]! + b[k]!) / 2));
			const high = Math.round((ha + hb) / 2);
			add(a, m, low, ha, high, kind);
			add(m, b, low, high, hb, kind);
		};
		for (let s = first * 4; s < (first + many) * 4; s += 4)
			add(
				...([
					[xz[s]!, xz[s + 1]!],
					[xz[s + 2]!, xz[s + 3]!]
				] as [number[], number[]]),
				...([lift[s]!, lift[s + 1]!, lift[s + 2]!, lift[s + 3]!] as [
					number,
					number,
					number,
					number
				])
			);
		cells.set([at / 4, (xz.length + more.xz.length - at) / 4], c + 3);
	}
	return {
		...ground,
		stepCells: cells,
		stepXZ: joined(xz, more.xz),
		stepLift: joined(lift, more.lift)
	};
}

/** The map's ground with small triangles wherever a bank has been heaped up. */
export const finer = (ground: Arrays): Arrays => finerSteps(finerPieces(ground));
