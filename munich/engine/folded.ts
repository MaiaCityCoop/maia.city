// Plans of the city have millions of squares, and most of them are like their neighbours: a whole
// street of one height, a lawn, the inside of a house. Folded, a run of equal squares is kept as
// one number and only the others are kept one by one. Every answer stays the same.

type Numbers = Int8Array | Uint8Array | Int16Array | Uint16Array;

/** Squares in one run, as a power of two. */
const BITS = 5;
const RUN = 1 << BITS;
const REST = RUN - 1;

export class Folded<T extends Numbers = Numbers> {
	/** For each run where its squares lie in `each`. Runs of one number share a place. */
	private readonly from: Uint32Array;
	private readonly each: T;
	readonly length: number;

	constructor(plan: T) {
		this.length = plan.length;
		const runs = Math.ceil(plan.length / RUN);
		const from = new Uint32Array(runs);
		const same = new Map<number, number>();
		const kept: number[] = [];
		for (let run = 0; run < runs; run++) {
			const start = run * RUN;
			const value = plan[start]!;
			let i = start + 1;
			const end = Math.min(start + RUN, plan.length);
			while (i < end && plan[i] === value) i++;
			const known = i === end ? same.get(value) : undefined;
			if (known === undefined) {
				if (i === end) same.set(value, kept.length);
				from[run] = kept.length * RUN;
				kept.push(start);
			} else from[run] = known * RUN;
		}
		this.from = from;
		this.each = new (plan.constructor as new (length: number) => T)(kept.length * RUN);
		kept.forEach((start, k) => {
			const own = plan.subarray(start, start + RUN);
			this.each.set(own, k * RUN);
			// The last run may be short: a run of one number is asked for by others too.
			if (own.length < RUN) this.each.fill(own[0]!, k * RUN + own.length, (k + 1) * RUN);
		});
	}

	/** One that was folded in a worker, where it lost what it can do on its way here. */
	static again<T extends Numbers>(told: Folded<T>): Folded<T> {
		return Object.assign(Object.create(Folded.prototype) as Folded<T>, told);
	}

	at(i: number): number {
		return this.each[this.from[i >> BITS]! + (i & REST)]!;
	}

	/** What it takes in memory. */
	get bytes(): number {
		return this.from.byteLength + this.each.byteLength;
	}
}
