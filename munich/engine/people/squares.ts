// Two plans of the same ground, one number a square each, for whoever only asks: what lies there and
// how high. Neighbours are mostly alike, along a street as across it, so eight by eight squares lie
// together: the few pairs of numbers that occur there, and for each square which of them it has.
// Every answer stays the same.

/** Squares on one side of a block, as a power of two. */
const BITS = 3;
const SIDE = 1 << BITS;
const MANY = SIDE * SIDE;
/** Bits a square takes when up to 2 ** bits pairs occur; 16 says the pairs lie there themselves. */
const STEPS = [0, 1, 2, 4, 16] as const;

export class Squares {
	private readonly across: number;

	private constructor(
		private readonly wide: number,
		/** Of each block where it lies in `each`, and in its lowest three bits which step it has. */
		private readonly from: Uint32Array,
		private readonly each: Uint16Array
	) {
		this.across = Math.ceil(wide / SIDE);
	}

	/** Lays a plan together, row of blocks by row of blocks: there are a quarter of a million. */
	static *of(cells: Uint8Array, lifts: Int8Array, wide: number): Generator<void, Squares> {
		const high = Math.ceil(cells.length / wide);
		const across = Math.ceil(wide / SIDE);
		const from = new Uint32Array(across * Math.ceil(high / SIDE));
		const out = new Folds();
		const own = new Uint16Array(MANY);
		for (let b = 0; b < from.length; b++) {
			const [left, top] = [(b % across) * SIDE, Math.floor(b / across) * SIDE];
			for (let k = 0; k < MANY; k++) {
				const [i, j] = [left + (k & (SIDE - 1)), top + (k >> BITS)];
				// Beyond the edge nobody asks: there it is like the square before.
				const at = i < wide && j < high ? j * wide + i : -1;
				own[k] = at < 0 ? own[k - 1]! : (cells[at]! << 8) | (lifts[at]! & 255);
			}
			from[b] = out.fold(own);
			if (b % 256 === 255) yield;
		}
		return new Squares(wide, from, out.each.slice(0, out.length));
	}

	/** The pair at a square, counted row by row through the whole plan. */
	private pair(at: number): number {
		const [i, j] = [at % this.wide, Math.floor(at / this.wide)];
		const block = this.from[(j >> BITS) * this.across + (i >> BITS)]!;
		const [step, start] = [block & 7, block >>> 3];
		const k = ((j & (SIDE - 1)) << BITS) | (i & (SIDE - 1));
		const bits = STEPS[step]!;
		if (bits === 0) return this.each[start]!;
		if (bits === 16) return this.each[start + k]!;
		const bit = k * bits;
		const word = this.each[start + (1 << bits) + (bit >> 4)]!;
		return this.each[start + ((word >> (bit & 15)) & ((1 << bits) - 1))]!;
	}

	cell = (at: number): number => this.pair(at) >> 8;
	lift = (at: number): number => (this.pair(at) << 24) >> 24;

	/** What it takes in memory. */
	get bytes(): number {
		return this.from.byteLength + this.each.byteLength;
	}
}

/** The blocks one after the other, in a list that grows. */
class Folds {
	each = new Uint16Array(1 << 16);
	length = 0;
	/** Whole blocks of one pair share a place. */
	private readonly plain = new Map<number, number>();
	/** The pairs of the block at hand, and which of them each of its squares has. */
	private readonly pairs = new Uint16Array(MANY);
	private readonly which = new Uint8Array(MANY);

	/** Finds the pairs of a block, and says how many there are. */
	private sort(own: Uint16Array): number {
		const { pairs, which } = this;
		let [many, last] = [0, 0];
		for (let k = 0; k < MANY; k++) {
			const pair = own[k]!;
			if (!many || pairs[last] !== pair) {
				for (last = 0; last < many && pairs[last] !== pair; ) last++;
				if (last === many) pairs[many++] = pair;
			}
			which[k] = last;
		}
		return many;
	}

	/** Writes one block and says where it lies and how. */
	fold(own: Uint16Array): number {
		const { pairs, which, plain } = this;
		const many = this.sort(own);
		const known = many === 1 ? plain.get(pairs[0]!) : undefined;
		if (known !== undefined) return known << 3;
		if (this.length + MANY > this.each.length) {
			const more = new Uint16Array(this.each.length * 2);
			more.set(this.each);
			this.each = more;
		}
		const [step, start] = [STEPS.findIndex((bits) => many <= 1 << bits), this.length];
		const bits = STEPS[step]!;
		if (step === 0) plain.set(pairs[0]!, start);
		if (bits === 16) {
			this.each.set(own, start);
			this.length += MANY;
			return ((start << 3) | step) >>> 0;
		}
		for (let n = 0; n < 1 << bits; n++) this.each[this.length++] = n < many ? pairs[n]! : 0;
		for (let word = 0; word < (MANY * bits) / 16; word++) {
			let sum = 0;
			for (let k = 0; k < 16 / bits; k++) sum |= which[(word * 16) / bits + k]! << (k * bits);
			this.each[this.length++] = sum;
		}
		return ((start << 3) | step) >>> 0;
	}
}
