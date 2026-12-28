// Everything that changes while the traffic runs, in one block of memory, so that a moment can be
// kept and brought back with a single copy.

/** Moving cars and bicycles at the busiest hour, buses among them, and trams. */
export const CARS = 640;
export const BUSES = 180;
/** The most lines and directions of buses. */
export const BUS_WAYS = 160;
export const BIKES = 160;
export const VEHICLES = CARS + BUSES + BIKES;
/** At most: the busiest hour of the timetable needs 46, and the last ones of the hour before. */
export const TRAMS = 56;

const NONE = -1;

export class State {
	readonly block: ArrayBuffer;
	/** Seconds since the start, in steps. */
	readonly clock: Int32Array;
	/** The hour of the timetable that trams follow. */
	readonly hour: Int32Array;
	// One entry per vehicle.
	readonly s: Float32Array;
	readonly v: Float32Array;
	readonly a: Float32Array;
	/** Metres driven, which turn the wheels. */
	readonly run: Float32Array;
	/** Seconds of standing at a line, and seconds left at a bus stop. */
	readonly wait: Float32Array;
	readonly halt: Float32Array;
	/** Seconds it has stood because of people on foot. */
	readonly shy: Float32Array;
	readonly path: Int32Array;
	/** The link chosen at the end of this lane, and whether it is granted. */
	readonly next: Int32Array;
	readonly granted: Int32Array;
	/** Links whose ground is still held: the last one, and the one before. */
	readonly held: Int32Array;
	readonly older: Int32Array;
	/** The two paths driven before this one. */
	readonly past: Int32Array;
	readonly past2: Int32Array;
	/** Who drives in front on the same path. */
	readonly ahead: Int32Array;
	/** The step in which it came to a stand at the line as the first of its lane, or 0. */
	readonly since: Int32Array;
	/** Who left the last lane just before this one, perhaps for another way. */
	readonly foe: Int32Array;
	/** Turns taken so far; the next choice depends on it. */
	readonly turns: Int32Array;
	readonly served: Int32Array;
	// One entry per path.
	readonly first: Int32Array;
	readonly last: Int32Array;
	readonly gone: Int32Array;
	/** Vehicles that hold a link, and metres of queue a lane's vehicles need, those to come too. */
	readonly busy: Int32Array;
	readonly stored: Float32Array;
	// One entry per tram.
	readonly tramS: Float32Array;
	readonly tramV: Float32Array;
	readonly tramA: Float32Array;
	readonly tramHalt: Float32Array;
	/** Seconds it has stood where there is no stop. */
	readonly tramWait: Float32Array;
	readonly tramShy: Float32Array;
	readonly tramStop: Int32Array;
	readonly tramRoute: Int32Array;
	/** Its line and direction, -1 for none, and the step at which it is due to leave the first stop. */
	readonly tramRun: Int32Array;
	readonly tramZero: Int32Array;
	/** What it goes on as at its end, and when that leaves. */
	readonly tramThen: Int32Array;
	readonly tramThenZero: Int32Array;
	/** The last knot of its way that it may drive into. */
	readonly tramGrant: Int32Array;
	/** Buses that should have set out on each line and have not come to its start yet. */
	readonly busOwed: Int32Array;
	// One entry per party of people on foot (folk/rounds.ts), beside the block: most have nothing to tell.
	/** Metres they are behind their plan, because they let somebody pass. */
	readonly late: Float32Array;
	/** Metres a second they walk now, as a share of what they had planned. */
	readonly gait: Float32Array;

	constructor(paths: number, parties = 0) {
		this.late = new Float32Array(parties);
		this.gait = new Float32Array(parties).fill(1);
		const f = [VEHICLES * 7, paths, TRAMS * 6].reduce((n, k) => n + k, 0);
		const i = [2, VEHICLES * 12, paths * 4, TRAMS * 7, BUS_WAYS].reduce((n, k) => n + k, 0);
		this.block = new ArrayBuffer((f + i) * 4);
		let at = 0;
		const floats = (n: number) => {
			const a = new Float32Array(this.block, at * 4, n);
			at += n;
			return a;
		};
		const ints = (n: number, fill = 0) => {
			const a = new Int32Array(this.block, at * 4, n).fill(fill);
			at += n;
			return a;
		};
		this.s = floats(VEHICLES);
		this.v = floats(VEHICLES);
		this.a = floats(VEHICLES);
		this.run = floats(VEHICLES);
		this.wait = floats(VEHICLES);
		this.halt = floats(VEHICLES);
		this.shy = floats(VEHICLES);
		this.stored = floats(paths);
		this.tramS = floats(TRAMS);
		this.tramV = floats(TRAMS);
		this.tramA = floats(TRAMS);
		this.tramHalt = floats(TRAMS);
		this.tramWait = floats(TRAMS);
		this.tramShy = floats(TRAMS);
		this.clock = ints(1);
		this.hour = ints(1);
		this.path = ints(VEHICLES, NONE);
		this.next = ints(VEHICLES, NONE);
		this.granted = ints(VEHICLES);
		this.since = ints(VEHICLES);
		this.held = ints(VEHICLES, NONE);
		this.older = ints(VEHICLES, NONE);
		this.past = ints(VEHICLES, NONE);
		this.past2 = ints(VEHICLES, NONE);
		this.ahead = ints(VEHICLES, NONE);
		this.foe = ints(VEHICLES, NONE);
		this.turns = ints(VEHICLES);
		this.served = ints(VEHICLES, NONE);
		this.first = ints(paths, NONE);
		this.last = ints(paths, NONE);
		this.gone = ints(paths, NONE);
		this.busy = ints(paths);
		this.tramStop = ints(TRAMS);
		this.tramRoute = ints(TRAMS, NONE);
		this.tramRun = ints(TRAMS, NONE);
		this.tramZero = ints(TRAMS);
		this.tramThen = ints(TRAMS, NONE);
		this.tramThenZero = ints(TRAMS);
		this.tramGrant = ints(TRAMS, NONE);
		this.busOwed = ints(BUS_WAYS);
	}

	/** A copy of this moment, with everybody on foot who is not where the plan has them. */
	keep(): ArrayBuffer {
		const { block, late, gait } = this;
		const off: number[] = [];
		for (let i = 0; i < late.length; i++)
			if (late[i]! > 0 || gait[i]! !== 1) off.push(i, late[i]!, gait[i]!);
		const out = new ArrayBuffer(block.byteLength + off.length * 4);
		new Uint8Array(out).set(new Uint8Array(block));
		new Float32Array(out, block.byteLength).set(off);
		return out;
	}

	/** Brings a kept moment back. */
	load(kept: ArrayBuffer): void {
		const { block, late, gait } = this;
		new Uint8Array(block).set(new Uint8Array(kept, 0, block.byteLength));
		late.fill(0);
		gait.fill(1);
		const off = new Float32Array(kept, block.byteLength);
		for (let k = 0; k < off.length; k += 3) {
			late[off[k]!] = off[k + 1]!;
			gait[off[k]!] = off[k + 2]!;
		}
	}
}
