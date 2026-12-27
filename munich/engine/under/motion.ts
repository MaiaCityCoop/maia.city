// How a train moves along its track: pulls away as its motors allow, rolls, brakes and stands, as a
// table over time worked out once. Afterwards every train on that track is a look-up.
import type { System } from './places';

/** Seconds between two entries of the table. */
const DT = 0.25;

type Way = {
	/** Metres per second squared from a stand, and the speed from which power is the limit. */
	pull: number;
	knee: number;
	most: number;
	brake: number;
	/** Seconds a train stands, at a plain station and at a crowded one. */
	stands: [number, number];
};
/** The U-Bahn's 80 km/h and the C train's strong start; the S-Bahn's 423 starts at 1 m/s². */
const WAYS: Record<System, Way> = {
	u: { pull: 1.2, knee: 10, most: 21, brake: 1.05, stands: [24, 32] },
	s: { pull: 1, knee: 13, most: 21, brake: 0.9, stands: [32, 42] }
};
const CROWDED = /^(marienplatz|karlsplatz|hauptbahnhof|sendlinger-tor|odeonsplatz)/;
/** Seconds over which a change of force is spread, so that nobody falls. */
const EASE = 1.5;

export type Halt = { station: string; at: number; arrives: number; leaves: number };

/** Speeds for one leg of `length` metres, from speed to speed. */
function leg(way: Way, length: number, from: number, stops: boolean, out: number[]): number {
	const first = out.length;
	let [s, v] = [0, from];
	while (s < length - 0.02) {
		const pull = way.pull * Math.min(1, way.knee / Math.max(v, 0.1));
		const ends = stops ? Math.sqrt(2 * way.brake * Math.max(length - s, 0)) : Infinity;
		v = Math.max(Math.min(v + pull * DT, way.most, ends), 0.02);
		s += v * DT;
		out.push(v);
	}
	// The last step goes a little too far: slow the whole leg down by that much.
	const share = length / s;
	for (let i = first; i < out.length; i++) out[i]! *= share;
	return out.at(-1)! * (stops ? 0 : 1);
}

/** Spreads each change over a moment. Every metre stays: the sum of the speeds is the same. */
function eased(speeds: number[], seconds: number): number[] {
	const half = Math.round(seconds / DT / 2);
	const at = (i: number) => speeds[Math.min(Math.max(i, 0), speeds.length - 1)]!;
	return speeds.map((_, i) => {
		let sum = 0;
		for (let k = -half; k <= half; k++) sum += at(i + k);
		return sum / (2 * half + 1);
	});
}

export class Motion {
	readonly halts: Halt[] = [];
	/** Seconds from the start of the track to its end. */
	readonly lasts: number;
	private readonly at: Float32Array;
	private readonly speed: Float32Array;

	constructor(system: System, stops: readonly { station: string; at: number }[], length: number) {
		const way = WAYS[system];
		let speeds: number[] = [];
		let v = way.most * 0.8;
		let from = 0;
		for (const { station, at } of stops) {
			leg(way, at - from, v, true, speeds);
			const arrives = speeds.length * DT;
			const stands = way.stands[CROWDED.test(station) ? 1 : 0];
			for (let k = 0; k < stands / DT; k++) speeds.push(0);
			this.halts.push({ station, at, arrives, leaves: speeds.length * DT });
			[v, from] = [0, at];
		}
		leg(way, length - from, 0, false, speeds);
		speeds = eased(eased(speeds, EASE), EASE * 0.6);
		this.lasts = speeds.length * DT;
		this.speed = new Float32Array(speeds.length + 1);
		this.at = new Float32Array(speeds.length + 1);
		let s = 0;
		speeds.forEach((now, i) => {
			this.speed[i] = now;
			this.at[i] = s;
			s += (now + (speeds[i + 1] ?? now)) * 0.5 * DT;
		});
		this.speed[speeds.length] = speeds.at(-1)!;
		this.at[speeds.length] = s;
		this.settle();
	}

	/** Rounding leaves a hand's breadth at the stops: spread it over the way there. */
	private settle(): void {
		let before = 0;
		let shift = 0;
		for (const halt of this.halts) {
			const from = Math.round((before + 3) / DT);
			const to = Math.round((halt.arrives + 3) / DT);
			const next = halt.at - this.at[to]!;
			const [a, b] = [this.at[from]!, this.at[to]!];
			const last = Math.round((halt.leaves - 3) / DT);
			for (let i = from; i < last; i++) {
				const share = Math.min((this.at[i]! - a) / Math.max(b - a, 1e-3), 1);
				this.at[i]! += shift + (next - shift) * share;
			}
			for (let i = last; i < Math.min(last + 6 / DT, this.at.length); i++) this.at[i]! += next;
			shift = next;
			before = halt.leaves;
		}
		const rest = Math.round((before + 3) / DT);
		for (let i = rest; i < this.at.length; i++) this.at[i]! += shift;
	}

	/** Metres along the track after `t` seconds. */
	where(t: number): number {
		const u = Math.min(Math.max(t / DT, 0), this.at.length - 1.001);
		const i = Math.floor(u);
		const k = u - i;
		return this.at[i]! * (1 - k) + this.at[i + 1]! * k;
	}

	/** Metres per second. */
	fast(t: number): number {
		const u = Math.min(Math.max(t / DT, 0), this.speed.length - 1.001);
		const i = Math.floor(u);
		const k = u - i;
		return this.speed[i]! * (1 - k) + this.speed[i + 1]! * k;
	}
}
