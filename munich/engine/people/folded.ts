// A model of the people as the page keeps it. The table on the card has every corner of every
// triangle, and most corners belong to several triangles that lie side by side: kept once, with a
// list of which one comes next, the same numbers take a quarter of the room. Not one bit is lost.

/** Numbers of one corner in the table. */
const CORNER = 8;
/** Corners of a chunk of the table (library.ts); a number for each of them is a multiple of eight. */
const BLOCK = 96;

/** Finds the corners that are alike down to the last bit, and which of them stands where. */
function alike(bits: Uint32Array): { order: Uint32Array; first: number[] } {
	const count = bits.length / CORNER;
	const order = new Uint32Array(count);
	const first: number[] = [];
	const room = 2 ** Math.ceil(Math.log2(Math.max(count, 1) * 2));
	const places = new Int32Array(room).fill(-1);
	for (let i = 0; i < count; i++) {
		let hash = 0;
		for (let k = 0; k < CORNER; k++) hash = Math.imul(hash ^ bits[i * CORNER + k]!, 0x9e3779b1);
		let at = (hash ^ (hash >>> 15)) & (room - 1);
		for (; places[at]! >= 0; at = (at + 1) & (room - 1)) {
			const other = first[places[at]!]! * CORNER;
			let k = 0;
			while (k < CORNER && bits[other + k] === bits[i * CORNER + k]) k++;
			if (k === CORNER) break;
		}
		if (places[at]! < 0) places[at] = first.push(i) - 1;
		order[i] = places[at]!;
	}
	return { order, first };
}

type Whole = Uint16Array | Uint32Array;
const bitsOf = (of: Float32Array) => new Uint32Array(of.buffer, of.byteOffset, of.length);
const marked = (mark: number, of: Whole): number => {
	for (let i = 0; i < of.length; i++) mark = Math.imul(mark ^ of[i]!, 0x01000193);
	return mark;
};
const equal = (a: Whole, b: Whole): boolean =>
	a.length === b.length && a.every((v, i) => v === b[i]);

/** What goes from one script to another. A class stays behind: what arrives there has its numbers,
 * and nothing that unfolds them. */
export type Sent = Readonly<{
	triangles: number;
	length: number;
	mark: number;
	corners: Float32Array;
	order: Whole;
}>;

export class Folded {
	/** How many numbers it has in the table. */
	readonly length: number;
	private readonly corners: Float32Array;
	private readonly order: Whole;
	/** The same for all models with the same numbers, and hardly ever for two others. */
	readonly mark: number;
	/** Whoever reads number after number gets the same ones, until nobody holds them any more. */
	private open?: WeakRef<Float32Array>;

	constructor(
		readonly triangles: number,
		data: Float32Array
	) {
		this.length = data.length;
		const { order, first } = alike(bitsOf(data));
		this.corners = new Float32Array(first.length * CORNER);
		first.forEach((i, n) => {
			this.corners.set(data.subarray(i * CORNER, (i + 1) * CORNER), n * CORNER);
		});
		this.order = first.length <= 0xffff ? new Uint16Array(order) : order;
		this.mark = [bitsOf(this.corners), this.order].reduce(marked, this.length);
	}

	get sent(): Sent {
		const { triangles, length, mark, corners, order } = this;
		return { triangles, length, mark, corners, order };
	}
	/** The same model where it was sent to; nothing is looked for a second time. */
	static again(sent: Sent): Folded {
		return Object.assign(Object.create(Folded.prototype) as Folded, sent);
	}

	/** Whether another one has the very same numbers. */
	same({ corners, order }: Folded): boolean {
		return equal(bitsOf(this.corners), bitsOf(corners)) && equal(this.order, order);
	}

	/** Writes it into the table, from this number on. */
	lay(out: Float32Array, at: number): void {
		const { corners, order } = this;
		for (let i = 0; i < order.length; i++) {
			const [from, to] = [order[i]! * CORNER, at + i * CORNER];
			for (let k = 0; k < CORNER; k++) out[to + k] = corners[from + k]!;
		}
	}

	/** All its numbers as the table has them, to be read only. */
	get data(): Float32Array {
		const known = this.open?.deref();
		if (known) return known;
		const out = new Float32Array(this.length);
		this.lay(out, 0);
		this.open = new WeakRef(out);
		return out;
	}

	/** The same model as it lies in a table that is read by its order. */
	get lain(): Lain {
		return (this.flat ??= new Lain(this));
	}
	private flat?: Lain;

	/** Its order as places in a table, then its corners, from this number on. */
	fold(out: Float32Array, at: number): void {
		const { corners, order } = this;
		const from = at + order.length;
		for (let i = 0; i < order.length; i++) out[at + i] = from / CORNER + order[i]!;
		out.set(corners, from);
	}
	/** How many numbers that takes. */
	get folds(): number {
		return this.order.length + this.corners.length;
	}
}

/** A model for a table on the card in which models lie folded (READ_LIBRARY): for every corner of
 * every triangle one number, which says where in the table its eight numbers are. */
export class Lain {
	readonly length: number;
	readonly mark: number;

	constructor(private readonly it: Folded) {
		// Every model begins with a whole chunk.
		this.length = Math.ceil(it.folds / BLOCK) * BLOCK;
		this.mark = it.mark;
	}
	same({ it }: Lain): boolean {
		return this.it.same(it);
	}
	lay(out: Float32Array, at: number): void {
		this.it.fold(out, at);
	}
}
