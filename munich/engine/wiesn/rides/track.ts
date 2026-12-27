// A closed track through the air for cars: a smooth line through given points with a rail up
// direction at each, and a table of when a car that only gravity drives is where.
import { type Matrix4, Vector3 } from 'three';
import type { V3 } from '../look/clay';

export type Knot = { p: V3; up?: V3 };
export type Spot = { p: Vector3; way: Vector3; up: Vector3; side: Vector3 };

const mix = (a: V3, b: V3, c: V3, d: V3, t: number): V3 =>
	[0, 1, 2].map((k) => {
		const [p, q, r, s] = [a[k]!, b[k]!, c[k]!, d[k]!];
		return (
			0.5 *
			(2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
		);
	}) as unknown as V3;

export class Track {
	readonly spots: Spot[] = [];
	readonly long: number;
	/** Metres from one spot to the next, and the seconds at which a car reaches each. */
	readonly step: number;
	private readonly at: number[] = [0];
	readonly lap: number;

	/** `lift` tells where a chain pulls the cars, by height and place; there they go slowly. */
	constructor(knots: readonly Knot[], step = 0.8, chain: (p: Vector3) => boolean = () => false) {
		const n = knots.length;
		const raw: { p: Vector3; up: Vector3 }[] = [];
		for (let i = 0; i < n; i++)
			for (let k = 0; k < 24; k++) {
				const four = [-1, 0, 1, 2].map((d) => knots[(i + d + n) % n]!) as [Knot, Knot, Knot, Knot];
				const up = four.map((q) => q.up ?? ([0, 1, 0] as V3)) as [V3, V3, V3, V3];
				raw.push({
					p: new Vector3(...mix(...(four.map((q) => q.p) as [V3, V3, V3, V3]), k / 24)),
					up: new Vector3(...mix(...up, k / 24)).normalize()
				});
			}
		let long = 0;
		const gone = raw.map(({ p }, i) => (i ? (long += p.distanceTo(raw[i - 1]!.p)) : 0));
		long += raw[raw.length - 1]!.p.distanceTo(raw[0]!.p);
		const count = Math.round(long / step);
		[this.long, this.step] = [long, long / count];
		for (let i = 0, j = 0; i < count; i++) {
			const want = i * this.step;
			while (j + 1 < raw.length && gone[j + 1]! < want) j++;
			const [a, b] = [raw[j]!, raw[(j + 1) % raw.length]!];
			const t = (want - gone[j]!) / ((gone[j + 1] ?? long) - gone[j]! || 1);
			const p = a.p.clone().lerp(b.p, t);
			this.spots.push({
				p,
				up: a.up.clone().lerp(b.up, t),
				way: new Vector3(),
				side: new Vector3()
			});
		}
		this.spots.forEach((s, i) => {
			const [before, after] = [this.spots[(i + count - 1) % count]!, this.spots[(i + 1) % count]!];
			s.way.subVectors(after.p, before.p).normalize();
			s.side.crossVectors(s.up, s.way).normalize();
			s.up.crossVectors(s.way, s.side).normalize();
		});
		this.drive(chain);
		this.lap = this.at[count]!;
	}

	private drive(chain: (p: Vector3) => boolean): void {
		const top = Math.max(...this.spots.map((s) => s.p.y));
		this.spots.forEach(({ p }, i) => {
			const fall = Math.sqrt(2 * 9.81 * Math.max(top - p.y, 0) * 0.82 + 9);
			this.at.push(this.at[i]! + this.step / (chain(p) ? 3.2 : fall));
		});
	}

	/** Where a car is that started `time` seconds ago, nose along the track, its floor on it. */
	place(time: number, into: Matrix4): Matrix4 {
		const t = ((time % this.lap) + this.lap) % this.lap;
		let [low, high] = [0, this.spots.length];
		while (high - low > 1) {
			const mid = (low + high) >> 1;
			if (this.at[mid]! <= t) low = mid;
			else high = mid;
		}
		const [a, b] = [this.spots[low]!, this.spots[(low + 1) % this.spots.length]!];
		const f = (t - this.at[low]!) / (this.at[low + 1]! - this.at[low]!);
		const mixed = (k: 'p' | 'way' | 'up' | 'side') => a[k].clone().lerp(b[k], f);
		return into.makeBasis(mixed('side'), mixed('up'), mixed('way')).setPosition(mixed('p'));
	}
}
