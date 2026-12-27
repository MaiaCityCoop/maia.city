// Tells the boards at the stops when the next trams and buses really come: from where each one is
// at this moment and how late it runs. For those that are not on the road yet the timetable speaks.
import { DWELL, HOUR } from '../traffic/network/lines/service';
import { STEP } from '../traffic/sim/cars';
import { BUSES, CARS, TRAMS } from '../traffic/sim/state';
import type { World } from '../traffic/sim/world';
import type { Stand, Way } from '.';
import { type Coming, live } from './live';

const DAY = 24 * HOUR;
/** Metres a second where the timetable does not say how fast, and seconds between two stops. */
const PACE = 8;
const LEAST = 10;
/** So many seconds a vehicle may have set out after its time and still be the one of that time. */
const LATE = 480;

/** A way as the traffic drives it: metres and seconds of its stops, and who is on it. */
type Driven = { at: number[]; after: number[]; names: string[]; riders: Rider[] };
/** One vehicle: metres, the stop it comes to next, seconds it still stands there or 0, and seconds
 * from now to its moment 0 of the timetable. */
type Rider = { s: number; stop: number; halt: number; zero: number };

/** What of the traffic is asked. */
export type Driving = Pick<World, 'plan' | 'now' | 'hour'>;

const rest = (n: number, by: number) => ((n % by) + by) % by;

/** Seconds until a vehicle stands at stop `k`, or null once it has left it. */
function until({ at, after }: Driven, { s, stop, halt, zero }: Rider, k: number): number | null {
	if (stop > k) return null;
	if (stop === k && halt > 0) return 0;
	const due = zero + after[k]! - DWELL;
	if (halt > 0) return Math.max(halt + after[k]! - after[stop]! - DWELL, due);
	const left = Math.max(at[stop]! - s, 0);
	const drive = stop ? Math.max(after[stop]! - after[stop - 1]! - DWELL, LEAST) : 0;
	const speed = stop ? (at[stop]! - at[stop - 1]!) / drive : PACE;
	const on = left / Math.min(Math.max(speed, 2), 14) + after[k]! - after[stop]!;
	return Math.max(on, due);
}

/** Which departures are on the road already: each vehicle is the one of the nearest free time. */
function onTheRoad(zeros: number[], riders: Rider[]): Set<number> {
	const out = new Set<number>();
	for (const { zero } of [...riders].sort((a, b) => a.zero - b.zero)) {
		let own = -1;
		zeros.forEach((z, i) => {
			const off = Math.abs(z - zero);
			if (off < LATE && !out.has(i) && (own < 0 || off < Math.abs(zeros[own]! - zero))) own = i;
		});
		if (own >= 0) out.add(own);
	}
	return out;
}

const keyOf = (line: string, sign: string, starts: number[], last: string) =>
	`${line} ${sign} ${starts.length} ${last}`;

export class Tracked {
	private readonly trams = new Map<string, number>();
	private readonly buses = new Map<Way, number>();

	constructor(private readonly world: Driving) {
		const { runs, buses } = world.plan;
		runs.forEach((r, i) => {
			this.trams.set(keyOf(r.number, r.to, r.starts, r.halts.at(-1)!.name), i);
		});
		buses.forEach((l, i) => this.buses.set(l.way, i));
	}

	private get second(): number {
		return this.world.now.clock[0]! * STEP;
	}
	/** Seconds of the day: the hour that is driven, and the seconds of it. */
	get now(): number {
		return this.world.hour * HOUR + rest(this.second, HOUR);
	}

	private tram(way: Way): Driven | null {
		const { plan, now } = this.world;
		const names = way.halts.map((h) => h.name).reverse();
		const n = names
			.map((last) => this.trams.get(keyOf(way.line, way.sign, way.starts, last)))
			.find((i) => i !== undefined);
		if (n === undefined) return null;
		const run = plan.runs[n]!;
		const first = (run.starts[0]! - way.starts[0]!) * 60;
		const riders: Rider[] = [];
		for (let t = 0; t < TRAMS; t++)
			if (now.tramRun[t] === n)
				riders.push({
					...{ s: now.tramS[t]!, stop: now.tramStop[t]!, halt: Math.max(now.tramHalt[t]!, 0) },
					zero: now.tramZero[t]! * STEP - this.second - first
				});
		const after = run.after.map((a) => a + first);
		return { at: plan.tramStops[n]!, after, names: run.halts.map((h) => h.name), riders };
	}

	private bus(way: Way): Driven | null {
		const { plan, now } = this.world;
		const n = this.buses.get(way);
		if (n === undefined) return null;
		const { halts } = plan.buses[n]!;
		const riders: Rider[] = [];
		for (let i = CARS; i < CARS + BUSES; i++) {
			// Who still waits at the first stop has no departure of its own yet.
			if (now.path[i] !== plan.busBase + n || !now.served[i]) continue;
			riders.push({
				...{ s: now.s[i]!, stop: now.served[i]!, halt: Math.max(now.halt[i]!, 0) },
				zero: now.turns[i]! * STEP - this.second
			});
		}
		const of = <T>(what: (h: (typeof halts)[number]) => T) => halts.map(what);
		return { at: of((h) => h.at), after: of((h) => h.after), names: of((h) => h.name), riders };
	}

	next({ calls }: Pick<Stand, 'calls'>): Coming[] {
		return calls.flatMap(({ way, halt }) =>
			halt === way.halts.length - 1 ? [] : this.calling(way, halt)
		);
	}

	private calling(way: Way, halt: number): Coming[] {
		const { name, after } = way.halts[halt]!;
		const driven = way.kind === 'tram' ? this.tram(way) : this.bus(way);
		// A line without a known way is not driven here: nobody is told to wait for it.
		if (!driven) return [];
		const told = { line: way.line, kind: way.kind, to: way.sign };
		const { riders } = driven;
		const same = (n: string, i: number) => n === name && Math.abs(driven.after[i]! - after) < 1;
		const k = driven.names.findIndex(same);
		const real = riders.flatMap((r): Coming[] => {
			const seconds = k < 0 ? null : until(driven, r, k);
			return seconds === null ? [] : [{ ...told, in: seconds }];
		});
		const zeros = way.starts.map((m) => rest(m * 60 - this.now + HOUR, DAY) - HOUR);
		const out = onTheRoad(zeros, riders);
		const planned = zeros.flatMap((zero, i): Coming[] => {
			const seconds = zero + after - DWELL;
			return seconds > 0 && !out.has(i) ? [{ ...told, in: seconds }] : [];
		});
		return [...real, ...planned];
	}
}

/** Joins the boards to a running traffic; the answer parts them again. */
export function track(world: Driving): () => void {
	const tracked = new Tracked(world);
	const next = (stand: Stand) => tracked.next(stand);
	live.next = next;
	live.now = () => tracked.now;
	return () => {
		if (live.next === next) live.next = live.now = null;
	};
}
