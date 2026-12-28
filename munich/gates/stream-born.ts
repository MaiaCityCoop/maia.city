// Which of the arrays that were made while it watches are still held by somebody. The page's own sum
// (stream-town.ts) also counts the code that a first visit has made the engine compile, some
// megabytes that look like arrays and are none: with the compiler off (BUN_JSC_useJIT=0) the
// Hackerbrücke leaves 2.7 MB in that sum, with it 7.5.
import { expect } from 'bun:test';

const KINDS = [
	...['Float32Array', 'Float64Array', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray'],
	...['Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'ArrayBuffer']
] as const;
/** Bytes from which on an array is followed. */
const LEAST = 16_000;

/** Bytes that later visits may add to the arrays of the first. */
const MORE = 0.5e6;
/** Bytes that the page's own count may go up after a first visit. The engine compiles what runs often
 * once more, whenever it finds the time: on GitHub 5.8 MB came as late as in a third visit to the
 * fair, and not one array with them. */
const LATE = 8e6;

type Visited = { page: number; held: number };
/** A later visit leaves nothing that the first has not left already. `held` are arrays alone. */
export function grows(first: Visited, last: Visited): void {
	expect(last.held - first.held).toBeLessThan(MORE);
	expect(last.page - first.page).toBeLessThan(LATE);
}

type Made = { byteLength: number };
type Maker = new (...all: unknown[]) => Made;
const all = globalThis as unknown as Record<string, Maker>;

export class Born {
	private readonly known: { it: WeakRef<Made>; bytes: number }[] = [];
	/** The least that any visit has left so far. */
	private least = Infinity;
	private readonly own = KINDS.map((kind) => [kind, all[kind]!] as const);

	constructor() {
		const { known } = this;
		for (const [kind, own] of this.own) {
			const watched: Maker = new Proxy(own, {
				construct(_, given, asked) {
					const it = Reflect.construct(own, given, asked === watched ? own : asked) as Made;
					const { byteLength: bytes } = it;
					if (bytes >= LEAST) known.push({ it: new WeakRef(it), bytes });
					return it;
				}
			});
			all[kind] = watched;
		}
	}

	/** Bytes of those that still live; asked for when nothing holds the others any more. */
	get alive(): number {
		return this.known.reduce((sum, { it, bytes }) => sum + (it.deref() ? bytes : 0), 0);
	}

	/** What really stays: the least of several counts, as rubbish that nobody holds may lie about for a
	 * while and is counted as long as it does (`calm` in stream-town.ts). Four quick counts are too
	 * soon now and then: in three of four runs of the fair 0.6 MB more were there, and gone 25 ms
	 * later. So whoever finds more than an earlier visit left asks on for a second. What somebody
	 * holds is still there then. */
	async left(): Promise<number> {
		let least = this.alive;
		for (let k = 0; k < 4 || (k < 44 && least > this.least); k++) {
			await Bun.sleep(k < 4 ? 3 : 25);
			Bun.gc(true);
			least = Math.min(least, this.alive);
		}
		this.least = Math.min(this.least, least);
		return least;
	}

	close(): void {
		for (const [kind, own] of this.own) all[kind] = own;
	}
}
