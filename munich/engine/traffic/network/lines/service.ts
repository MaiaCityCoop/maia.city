// Which trams run in an hour, by the timetable. An hour is a round: minute 60 is minute 0 again, so
// the city can stay in the same hour for as long as somebody looks at it.
import type { Paths } from '../paths';
import { PAST, type Run } from './routes';

export const HOUR = 3600;
/** Seconds at a stop with nobody late, and to clear the tram at the end of its line. */
export const DWELL = 18;
const CLEARED = 25;
/** An empty one is at the terminus so long before it is due to leave. */
const READY = 150;
/** Whoever would wait longer than this at the end of the line goes to the depot instead. */
const PATIENT = 900;
/** Metres a second on the way in from the edge of the world and out to it. */
const EDGE = 8;

/** One run with the second of the hour at which it leaves its first stop. */
type Leg = { run: number; zero: number };
/** What one tram does from the edge of the world, or from a loop, until it leaves again. */
export type Trip = { legs: Leg[]; begin: number; end: number };
/** Where a tram is at a second of its run: metres, its next stop, and seconds it still stands. */
export type Spot = { s: number; stop: number; halt: number };

const round = (s: number) => ((s % HOUR) + HOUR) % HOUR;

export class Service {
	private readonly hours = new Map<number, Trip[]>();

	constructor(
		readonly runs: Run[],
		private readonly paths: Paths,
		private readonly rails: number
	) {}

	/** What a tram on a run has on its sign at a place of it: which of the signs. */
	sign(run: number, s: number): number {
		const r = this.runs[run]!;
		if (s > r.serves[0] && s < r.serves[1]) return r.sign;
		return this.runs.find((o) => !o.number)?.sign ?? r.sign;
	}

	private long(run: Run): number {
		return this.paths.length[this.rails + run.route]!;
	}
	/** Seconds from the edge of the world to the moment the first stop is left. */
	private lead(run: Run): number {
		return (run.halts[0]!.at + PAST) / EDGE + DWELL;
	}
	private tail(run: Run): number {
		const left = Math.max(this.long(run) - run.halts.at(-1)!.at, 0);
		return run.after.at(-1)! + (run.next.length ? CLEARED : (left + 40) / EDGE);
	}

	/** Every tram of an hour of the day. */
	of(hour: number): Trip[] {
		const h = ((Math.floor(hour) % 24) + 24) % 24;
		let trips = this.hours.get(h);
		if (!trips) this.hours.set(h, (trips = this.build(h)));
		return trips;
	}

	private build(h: number): Trip[] {
		const legs = (keep: (r: Run) => boolean): Leg[] =>
			this.runs.flatMap((r, run) =>
				keep(r)
					? r.starts
							.filter((m) => Math.floor((m % 1440) / 60) === h)
							.map((m) => ({ run, zero: (m % 60) * 60 }))
					: []
			);
		const alone = legs((r) => !r.begins && !r.next.length).map((l) => this.trip([l]));
		const places = new Map<string, number[]>();
		for (const r of this.runs) if (r.next.length) places.set(r.next.join(), r.next);
		const turning = [...places].flatMap(([key, next]) =>
			this.turns(
				legs((r) => r.next.join() === key && r.empty > 0),
				legs((r) => next.includes(this.runs.indexOf(r)))
			)
		);
		return [...alone, ...turning].sort((a, b) => a.begin - b.begin || a.end - b.end);
	}

	private trip(legs: Leg[]): Trip {
		const [first, last] = [legs[0]!, legs.at(-1)!];
		return {
			legs,
			begin: first.zero - this.lead(this.runs[first.run]!),
			end: last.zero + this.tail(this.runs[last.run]!)
		};
	}

	/**
	 * At a terminus whoever comes first leaves first. Where the hour has more departures than trams
	 * coming in, an empty one comes in; where it has fewer, the tram goes out empty.
	 */
	private turns(coming: Leg[], going: Leg[]): Trip[] {
		const there = (l: Leg) => l.zero + this.tail(this.runs[l.run]!);
		const ins = [...coming];
		const outs = [...going];
		const wait = (a: Leg, d: Leg) => round(d.zero - there(a));
		const emptyFor = (d: Leg) =>
			this.runs.find((r) => r.next.includes(d.run) && r.empty > 0)?.empty ?? -1;
		while (ins.length < outs.length) {
			const alone = (d: Leg) => Math.min(...ins.map((a) => wait(a, d)), HOUR);
			const d = outs.reduce((x, y) => (alone(y) > alone(x) ? y : x));
			const run = emptyFor(d);
			ins.push({ run, zero: d.zero - READY - this.tail(this.runs[run]!) });
		}
		while (outs.length < ins.length) {
			const alone = (a: Leg) => Math.min(...outs.map((d) => wait(a, d)), HOUR);
			const a = ins.reduce((x, y) => (alone(y) > alone(x) ? y : x));
			const next = this.runs[a.run]!.next.find((r) => this.runs[r]!.empty > 0)!;
			outs.push({ run: this.runs[next]!.empty, zero: there(a) + 30 });
		}
		ins.sort((a, b) => round(there(a)) - round(there(b)));
		outs.sort((a, b) => round(a.zero) - round(b.zero));
		let best: { sum: number; by: number } = { sum: Infinity, by: 0 };
		for (let by = 0; by < outs.length; by++) {
			const sum = ins.reduce((n, a, i) => n + wait(a, outs[(i + by) % outs.length]!), 0);
			if (sum < best.sum) best = { sum, by };
		}
		return ins.flatMap((a, i) => {
			const d = outs[(i + best.by) % outs.length]!;
			const zero = there(a) + wait(a, d);
			const [into, out] = [emptyFor(d), this.runs[this.runs[a.run]!.next[0]!]!.empty];
			if (zero - there(a) < PATIENT || into < 0 || out < 0)
				return [this.trip([a, { run: d.run, zero }])];
			const zeroIn = zero - READY - this.tail(this.runs[into]!);
			return [
				this.trip([a, { run: out, zero: there(a) + 30 }]),
				this.trip([
					{ run: into, zero: zeroIn },
					{ run: d.run, zero }
				])
			];
		});
	}

	/** Where a tram on a run is so many seconds after it was due to leave the first stop. */
	spot(run: number, e: number): Spot {
		const r = this.runs[run]!;
		const stand = (i: number) => r.halts[i]!.at + PAST;
		if (e < 0) {
			const back = Math.max(-e - DWELL, 0) * EDGE;
			const most = r.begins ? r.halts[0]!.at - r.wait : Infinity;
			return { s: stand(0) - Math.min(back, most), stop: 0, halt: most && back ? 0 : -e };
		}
		const i = r.after.findIndex((a) => a > e);
		if (i < 0) {
			const n = r.after.length - 1;
			const on = e - r.after[n]!;
			if (r.next.length) return { s: stand(n), stop: n, halt: Math.max(CLEARED - on, 0.2) };
			return { s: stand(n) + on * EDGE, stop: n + 1, halt: 0 };
		}
		const [a, b] = [r.after[i - 1]!, r.after[i]!];
		const share = (e - a) / Math.max(b - a - DWELL, 1);
		if (share >= 1) return { s: stand(i), stop: i, halt: b - e };
		return { s: stand(i - 1) + (stand(i) - stand(i - 1)) * share, stop: i, halt: 0 };
	}
}
