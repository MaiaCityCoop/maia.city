// Everything that changes while the traffic runs, in one block of memory, so that a moment can be
// kept and brought back with a single copy.

/** Moving cars and bicycles at the busiest hour, buses among them, and trams. */
export const CARS = 640;
export const BUSES = 14;
export const BIKES = 160;
export const VEHICLES = CARS + BUSES + BIKES;
export const TRAMS = 16;

const NONE = -1;

export class State {
	readonly block: ArrayBuffer;
	/** Seconds since the start, in steps. */
	readonly clock: Int32Array;
	// One entry per vehicle.
	readonly s: Float32Array;
	readonly v: Float32Array;
	readonly a: Float32Array;
	/** Metres driven, which turn the wheels. */
	readonly run: Float32Array;
	/** Seconds of standing at a line, and seconds left at a bus stop. */
	readonly wait: Float32Array;
	readonly halt: Float32Array;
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
	readonly tramStop: Int32Array;
	readonly tramRoute: Int32Array;

	constructor(paths: number) {
		const f = [VEHICLES * 6, paths, TRAMS * 4].reduce((n, k) => n + k, 0);
		const i = [1, VEHICLES * 11, paths * 4, TRAMS * 2].reduce((n, k) => n + k, 0);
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
		this.stored = floats(paths);
		this.tramS = floats(TRAMS);
		this.tramV = floats(TRAMS);
		this.tramA = floats(TRAMS);
		this.tramHalt = floats(TRAMS);
		this.clock = ints(1);
		this.path = ints(VEHICLES, NONE);
		this.next = ints(VEHICLES, NONE);
		this.granted = ints(VEHICLES);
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
	}

	keep(): ArrayBuffer {
		return this.block.slice(0);
	}

	/** Brings a kept moment back. */
	load(kept: ArrayBuffer): void {
		new Uint8Array(this.block).set(new Uint8Array(kept));
	}
}
