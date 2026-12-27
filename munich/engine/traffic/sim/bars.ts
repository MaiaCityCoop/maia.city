// Barriers across a path that last one step: a tram that is coming, or the back of one in front.
/** Speed of a bar that is a closed crossing, not the back of a tram. */
export const SHUT = -1;
/** Speed of a bar where a tram is about to join: it holds even for those who leave a crossing. */
export const JOIN = -2;
/** Speed of a bar that only keeps others from turning in: a bus waits to come the other way. */
export const KEEP = -3;

export class Bars {
	readonly head: Int32Array;
	readonly next: Int32Array;
	readonly at: Float32Array;
	readonly v: Float32Array;
	/** Metres of each lane that buses fill, or will fill soon. */
	readonly load: Float32Array;
	private readonly touched: Int32Array;
	private count = 0;

	constructor(paths: number, room = 4096) {
		this.load = new Float32Array(paths);
		this.head = new Int32Array(paths).fill(-1);
		this.next = new Int32Array(room);
		this.at = new Float32Array(room);
		this.v = new Float32Array(room);
		this.touched = new Int32Array(room);
	}

	clear(): void {
		for (let k = 0; k < this.count; k++) this.head[this.touched[k]!] = -1;
		this.count = 0;
		this.load.fill(0);
	}

	put(path: number, at: number, v: number): void {
		const k = this.count;
		if (k >= this.next.length) return;
		this.next[k] = this.head[path]!;
		this.head[path] = k;
		this.at[k] = at;
		this.v[k] = v;
		this.touched[k] = path;
		this.count++;
	}
}
