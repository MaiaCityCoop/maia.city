// A closed track through the air, laid the way a builder of coasters lays it: a line without a
// kink, a car that only its height drives, and rails that lean to wherever the car's weight pulls,
// so that everybody is pressed into the seat and nobody to the side.
import { type Matrix4, Vector3 } from 'three';
import type { V3 } from '../look/clay';
import { G } from './pace';

export type Spot = { p: Vector3; way: Vector3; up: Vector3; side: Vector3 };
export type Laid = {
	/** Metres from spot to spot. */
	step?: number;
	/** Metres over which a kink is spread. */
	soft?: number;
	/** The pace at a place in metres a second, given the pace before it and the metres to go. */
	pace: (v: number, fall: number, step: number, p: Vector3, s: number, long: number) => number;
	/** Metres over which the rails turn into a new lean. */
	leans?: number;
};
type P3 = [number, number, number];

/** Evenly spaced points on a closed line through the given ones. */
function even(line: readonly V3[], step: number): P3[] {
	const n = line.length;
	const gone = [0];
	for (let i = 1; i <= n; i++) {
		const [a, b] = [line[i - 1]!, line[i % n]!];
		gone.push(gone[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
	}
	const count = Math.round(gone[n]! / step);
	const out: P3[] = [];
	for (let i = 0, j = 0; i < count; i++) {
		const want = (i / count) * gone[n]!;
		while (gone[j + 1]! < want) j++;
		const t = (want - gone[j]!) / (gone[j + 1]! - gone[j]! || 1);
		const [a, b] = [line[j]!, line[(j + 1) % n]!];
		out.push([0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t) as P3);
	}
	return out;
}
/** Every point moves to the middle of its neighbours, again and again. */
function smoothed(at: P3[], times: number): P3[] {
	const n = at.length;
	const flat = new Float64Array(n * 3);
	at.forEach((p, i) => flat.set(p, i * 3));
	let [now, next] = [flat, new Float64Array(n * 3)];
	for (let k = 0; k < times; k++) {
		for (let i = 0; i < n; i++) {
			const [a, b] = [((i + n - 1) % n) * 3, ((i + 1) % n) * 3];
			for (let c = 0; c < 3; c++)
				next[i * 3 + c] = (now[a + c]! + 2 * now[i * 3 + c]! + now[b + c]!) / 4;
		}
		[now, next] = [next, now];
	}
	return at.map((_, i) => [now[i * 3]!, now[i * 3 + 1]!, now[i * 3 + 2]!]);
}

export class Rails {
	readonly spots: Spot[] = [];
	readonly step: number;
	readonly long: number;
	/** Metres a second, and how many times their weight people feel, at every spot. */
	readonly v: number[] = [];
	readonly felt: number[] = [];
	/** The second at which a car that starts at nought reaches each spot. */
	private readonly when: number[] = [0];
	readonly lap: number;

	constructor(line: readonly V3[], { step = 0.4, soft = 2.4, pace, leans = 2 }: Laid) {
		// A spread of `soft` metres needs so many rounds of the simplest average.
		const rounds = Math.round(2 * (soft / step) ** 2);
		const at = even(smoothed(even(line, step), rounds), step);
		const n = at.length;
		const p = at.map((q) => new Vector3(...q));
		this.long = p.reduce((sum, q, i) => sum + q.distanceTo(p[(i + 1) % n]!), 0);
		this.step = this.long / n;
		const way = p.map((_, i) =>
			p[(i + 1) % n]!.clone()
				.sub(p[(i + n - 1) % n]!)
				.normalize()
		);
		this.paces(p, pace);
		this.lap = this.when[n]!;
		// What a car's guests feel: the way it bends at this pace, and their own weight.
		const pull = p.map((q, i) => {
			const bend = p[(i + 1) % n]!.clone()
				.add(p[(i + n - 1) % n]!)
				.addScaledVector(q, -2);
			bend.multiplyScalar((this.v[i]! / this.step) ** 2);
			bend.y += G;
			return bend.addScaledVector(way[i]!, -bend.dot(way[i]!));
		});
		this.felt = pull.map((q) => q.length() / G);
		const lean = smoothed(
			pull.map((q) => [q.x, q.y + 0.6, q.z]),
			Math.round(2 * (leans / this.step) ** 2)
		);
		p.forEach((q, i) => {
			const up = new Vector3(...lean[i]!);
			up.addScaledVector(way[i]!, -up.dot(way[i]!)).normalize();
			const side = new Vector3().crossVectors(up, way[i]!).normalize();
			this.spots.push({ p: q, way: way[i]!, up, side });
		});
	}

	private paces(p: Vector3[], pace: Laid['pace']): void {
		const n = p.length;
		let v = 0;
		for (let i = 0; i < n; i++) {
			const fall = p[(i + n - 1) % n]!.y - p[i]!.y;
			v = pace(v, i ? fall : 0, this.step, p[i]!, i * this.step, this.long);
			this.v.push(v);
		}
		for (let i = 0; i < n; i++) {
			const mean = (this.v[i]! + this.v[(i + 1) % n]!) / 2;
			this.when.push(this.when[i]! + this.step / Math.max(mean, 0.02));
		}
	}

	/** Metres from the start after so many seconds of the lap. */
	at(time: number): number {
		const t = Math.min(Math.max(time, 0), this.lap);
		let [low, high] = [0, this.spots.length];
		while (high - low > 1) {
			const mid = (low + high) >> 1;
			if (this.when[mid]! <= t) low = mid;
			else high = mid;
		}
		const [a, b] = [this.v[low]!, this.v[(low + 1) % this.v.length]!];
		const lasts = this.when[low + 1]! - this.when[low]!;
		const u = (t - this.when[low]!) / lasts;
		// Between two spots the pace changes evenly, so the way bends with it.
		const mean = Math.max((a + b) / 2, 1e-6);
		return (low + (u * a + (u * u * (b - a)) / 2) / mean) * this.step;
	}
	/** Metres a second there. */
	paceAt(s: number): number {
		const [i, f] = this.near(s);
		return this.v[i]! + (this.v[(i + 1) % this.v.length]! - this.v[i]!) * f;
	}
	feltAt(s: number): number {
		const [i, f] = this.near(s);
		return this.felt[i]! + (this.felt[(i + 1) % this.felt.length]! - this.felt[i]!) * f;
	}
	private near(s: number): [number, number] {
		const n = this.spots.length;
		const k = (((s / this.step) % n) + n) % n;
		const i = Math.min(Math.floor(k), n - 1);
		return [i, k - i];
	}
	/** The frame of a car whose middle is `s` metres from the start: its left, up, ahead. Four spots
	 * have a say in every place, so that neither the way nor its bend ever jumps. */
	place(s: number, into: Matrix4): Matrix4 {
		const [i, f] = this.near(s);
		const { spots } = this;
		const n = spots.length;
		const e = 1 - f;
		const share = [
			(e * e * e) / 6,
			(3 * f * f * f - 6 * f * f + 4) / 6,
			(3 * e * e * e - 6 * e * e + 4) / 6,
			(f * f * f) / 6
		];
		for (const v of [way, up, spot]) v.set(0, 0, 0);
		for (let k = 0; k < 4; k++) {
			const one = spots[(i + n + k - 1) % n]!;
			way.addScaledVector(one.way, share[k]!);
			up.addScaledVector(one.up, share[k]!);
			spot.addScaledVector(one.p, share[k]!);
		}
		way.normalize();
		side.crossVectors(up, way).normalize();
		up.crossVectors(way, side);
		return into.makeBasis(side, up, way).setPosition(spot);
	}
}
const [way, up, side, spot] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
