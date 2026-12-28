// The ways people walk as the page of a phone keeps them. The card has them as they were laid, four
// whole numbers for every sample; the page only asks now and then where somebody is who is near. So
// each sample lies here in half the room, as steps of a millimetre from the first one of its block.
import type { Loop } from './loops';

/** Samples in a block: 25 metres of a way, so no step is larger than two bytes hold. */
const BLOCK = 32;
/** Steps in a metre, and in half a turn. */
const [METRE, HALF] = [1000, 32767];
/** Numbers of a sample: x, y, z and heading, as in Ways. */
const WIDE = 4;

export class Trail {
	private constructor(
		/** x, y and z of the first sample of every block, loop after loop. */
		private readonly from: Float32Array,
		private readonly steps: Int16Array,
		/** The first block of every loop, by its first sample. */
		private readonly first: ReadonlyMap<number, number>
	) {}

	static *of(at: Float32Array, loops: readonly Loop[]): Generator<void, Trail> {
		const blocks = loops.reduce((n, { count }) => n + Math.ceil(count / BLOCK), 0);
		const most = loops.reduce((n, { start, count }) => Math.max(n, start + count), 0);
		const from = new Float32Array(blocks * 3);
		const steps = new Int16Array(most * WIDE);
		const first = new Map<number, number>();
		let block = 0;
		for (const { start, count } of loops) {
			first.set(start, block);
			for (let k = 0; k < count; k++) {
				const n = (start + k) * WIDE;
				const own = (block + Math.floor(k / BLOCK)) * 3;
				if (k % BLOCK === 0) from.set(at.subarray(n, n + 3), own);
				for (let i = 0; i < 3; i++)
					steps[n + i] = Math.round((at[n + i]! - from[own + i]!) * METRE);
				steps[n + 3] = Math.round((at[n + 3]! / Math.PI) * HALF);
			}
			block += Math.ceil(count / BLOCK);
			if (block % 8 === 0) yield;
		}
		return new Trail(from, steps, first);
	}

	get bytes(): number {
		return this.from.byteLength + this.steps.byteLength;
	}

	/** The block in which the loop begins that has this sample as its first one. */
	blockOf(start: number): number {
		return this.first.get(start) ?? 0;
	}

	/** Puts sample `k` of the loop that begins at `start`, in `block`, into a row of four. */
	read(block: number, start: number, k: number, out: Float64Array): void {
		const { from, steps } = this;
		const [n, own] = [(start + k) * WIDE, (block + Math.floor(k / BLOCK)) * 3];
		for (let i = 0; i < 3; i++) out[i] = from[own + i]! + steps[n + i]! / METRE;
		out[3] = (steps[n + 3]! / HALF) * Math.PI;
	}
}
