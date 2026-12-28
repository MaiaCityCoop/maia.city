// The way over the lake for whoever rows a guest: round the islands, clear of the banks, to a
// landing. The lake is a grid of four metres; every landing has a chart of how far each square is
// from it, and the boat always rows towards the nearer squares.
import { SHORE } from '../../../lake/place';
import { swing } from '../../../move/wish';
import { made } from '../../../render/queue';
import { type Afloat, type Hull, speedOf } from './hull';
import { clearance, type Landing } from './shore';

const CELL = 4;
const [MIN_X, MIN_Z] = [0, 1].map((k) => Math.min(...SHORE.map((p) => p[k]!))) as [number, number];
const [MAX_X, MAX_Z] = [0, 1].map((k) => Math.max(...SHORE.map((p) => p[k]!))) as [number, number];
const WIDE = Math.ceil((MAX_X - MIN_X) / CELL);
const LONG = Math.ceil((MAX_Z - MIN_Z) / CELL);
/** Metres of open water a boat wants around it. */
const ROOM = 3.2;

const middle = (i: number): readonly [number, number] => [
	MIN_X + ((i % WIDE) + 0.5) * CELL,
	MIN_Z + (Math.floor(i / WIDE) + 0.5) * CELL
];
const cellOf = (x: number, z: number): number => {
	const u = Math.min(Math.max(Math.floor((x - MIN_X) / CELL), 0), WIDE - 1);
	const v = Math.min(Math.max(Math.floor((z - MIN_Z) / CELL), 0), LONG - 1);
	return v * WIDE + u;
};

/** Squares after which a picture that is running may go on. */
const LOT = 400;

/** What it costs to be in a square: more near a bank, nothing one could pay on land. */
let costs: Float32Array | undefined;
const cost = (): Float32Array => costs ?? made(costing());
function* costing(): Generator<void, Float32Array> {
	if (costs) return costs;
	const all = new Float32Array(WIDE * LONG);
	for (let i = 0; i < all.length; i++) {
		if (i % LOT === LOT - 1) yield;
		const free = clearance(...middle(i));
		all[i] = free < ROOM ? Infinity : 1 + Math.max(9 - free, 0) * 0.25;
	}
	costs = all;
	return all;
}

const AROUND = [-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => [u, v] as const));

/** Metres to `(x, z)` from every square, by water. */
function* chart(x: number, z: number): Generator<void, Float32Array> {
	const price = yield* costing();
	const far = new Float32Array(WIDE * LONG).fill(Infinity);
	let edge = [nearest(x, z, price)];
	let done = 0;
	far[edge[0]!] = 0;
	// Squares are taken up in rounds until none gets nearer any more.
	while (edge.length) {
		if ((done += edge.length) > 2 * LOT) {
			done = 0;
			yield;
		}
		const next = new Set<number>();
		for (const i of edge) {
			const [u, v] = [i % WIDE, Math.floor(i / WIDE)];
			for (const [du, dv] of AROUND) {
				const [a, b] = [u + du, v + dv];
				if (a < 0 || b < 0 || a >= WIDE || b >= LONG) continue;
				const k = b * WIDE + a;
				const d = far[i]! + Math.hypot(du, dv) * CELL * price[k]!;
				if (d < far[k]! - 1e-3) {
					far[k] = d;
					next.add(k);
				}
			}
		}
		edge = [...next];
	}
	return far;
}

/** The free square nearest to a place. */
function nearest(x: number, z: number, price: Float32Array, far?: Float32Array): number {
	let [best, least] = [cellOf(x, z), Infinity];
	for (let i = 0; i < price.length; i++) {
		if (price[i] === Infinity || far?.[i] === Infinity) continue;
		const [a, b] = middle(i);
		const d = Math.hypot(a - x, b - z);
		if (d < least) [best, least] = [i, d];
	}
	return best;
}

/** Charts by the place they lead to: the lake does not change. */
const charts = new Map<string, Float32Array>();
const keyOf = ({ fromX, fromZ }: Landing) => `${fromX.toFixed(2)} ${fromZ.toFixed(2)}`;

export class Pilot {
	private readonly aim = { x: 0, z: 0 };
	private last: { to: Landing; map: Float32Array } | null = null;

	/** Whether one can row from one landing to another. */
	joins(from: Landing, to: Landing): boolean {
		return this.map(from)[nearest(to.fromX, to.fromZ, cost())]! < Infinity;
	}

	/** Draws the chart to a landing, unless there is one. */
	*learns(to: Landing): Generator<void, void> {
		if (!charts.has(keyOf(to))) charts.set(keyOf(to), yield* chart(to.fromX, to.fromZ));
	}

	/** Metres by water from a place to a landing. */
	far(x: number, z: number, to: Landing): number {
		const map = this.map(to);
		return map[nearest(x, z, cost(), map)]!;
	}

	private map(to: Landing): Float32Array {
		if (to === this.last?.to) return this.last.map;
		if (!charts.has(keyOf(to))) made(this.learns(to));
		const map = charts.get(keyOf(to))!;
		this.last = { to, map };
		return map;
	}

	/** The square some lengths ahead on the way. */
	private ahead(b: Afloat, to: Landing): { x: number; z: number } {
		const { aim } = this;
		const map = this.map(to);
		let i = cellOf(b.x, b.z);
		if (map[i] === Infinity) i = nearest(b.x, b.z, cost(), map);
		for (let k = 0; k < 4; k++) {
			let best = i;
			const [u, v] = [i % WIDE, Math.floor(i / WIDE)];
			for (const [du, dv] of AROUND) {
				const [a, c] = [u + du, v + dv];
				if (a < 0 || c < 0 || a >= WIDE || c >= LONG) continue;
				if (map[c * WIDE + a]! < map[best]!) best = c * WIDE + a;
			}
			i = best;
		}
		[aim.x, aim.z] = middle(i);
		if (map[i] === 0) [aim.x, aim.z] = [to.fromX, to.fromZ];
		return aim;
	}

	/** Works the boat towards a landing. True when it lies before it, and still. */
	steer(b: Afloat, hull: Hull, to: Landing, others: readonly Afloat[]): boolean {
		const left = Math.hypot(b.x - to.fromX, b.z - to.fromZ);
		const v = speedOf(b);
		if (left < 1.2 || (left < 3 && v < 0.1)) {
			b.ahead = v > 0.12 ? -0.8 * Math.sign(b.vx * Math.sin(b.yaw) - b.vz * Math.cos(b.yaw)) : 0;
			b.side = 0;
			return v < 0.12;
		}
		const aim = left < 14 ? { x: to.fromX, z: to.fromZ } : this.ahead(b, to);
		let off = swing(b.yaw, Math.atan2(aim.x - b.x, b.z - aim.z));
		// Whoever comes towards us is passed on the right.
		for (const o of others) {
			if (o === b) continue;
			const [dx, dz] = [o.x - b.x, o.z - b.z];
			const d = Math.hypot(dx, dz);
			const before = (dx * Math.sin(b.yaw) - dz * Math.cos(b.yaw)) / (d || 1);
			if (d < 13 && before > 0.6 && left > 14) off += (13 - d) * 0.09;
		}
		b.side = Math.min(Math.max(off * 1.7 - b.w * 1.4, -1), 1);
		// Nobody rows hard into a turn, nor against the jetty.
		const calm = Math.min(Math.max(1.25 - Math.abs(off) * 1.3, 0), 1);
		const slow = Math.min(Math.max((left - v * v * 4) / 5, 0.12), 1);
		b.ahead = 0.82 * calm * slow;
		if (hull.beat === 0 && Math.abs(off) > 1) b.ahead = Math.max(b.ahead, 0.3);
		return false;
	}
}
