// What somebody rows themselves cannot be worked out again from the second alone. So a boat notes
// where it was, five times a second, and a film that plays the journey again finds it there.

const RATE = 5;
const MOST = RATE * 60 * 10;

export class Track<K extends string> {
	private readonly data: Float32Array;
	/** The number of the oldest note and of the newest. */
	private from = 0;
	private last = -1;

	constructor(private readonly keys: readonly K[]) {
		this.data = new Float32Array(MOST * keys.length);
	}

	/** Called with every step of the lake; keeps every note that is due. */
	note(time: number, of: Record<K, number>): void {
		const n = Math.floor(time * RATE + 1e-6);
		if (n <= this.last) return;
		if (n > this.last + 1) this.from = n;
		this.last = n;
		this.from = Math.max(this.from, n - MOST + 1);
		const k = (n % MOST) * this.keys.length;
		this.keys.forEach((key, i) => {
			this.data[k + i] = of[key];
		});
	}

	/** Whether a second is kept. */
	knows(time: number): boolean {
		return time * RATE >= this.from && time * RATE < this.last;
	}

	/** Writes what was at a second into `out`. */
	at(time: number, out: Record<K, number>): void {
		const u = time * RATE;
		const n = Math.min(Math.max(Math.floor(u), this.from), Math.max(this.last - 1, this.from));
		const t = Math.min(Math.max(u - n, 0), 1);
		const [a, b] = [n, n + 1].map((i) => (i % MOST) * this.keys.length) as [number, number];
		for (let i = 0; i < this.keys.length; i++)
			out[this.keys[i]!] = this.data[a + i]! + (this.data[b + i]! - this.data[a + i]!) * t;
	}
}
