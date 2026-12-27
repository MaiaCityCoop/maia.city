// Finds quickly which contacts of a route with the roads are still ahead of a tram.
import type { Contact } from '../contacts';

export class Ahead {
	/** How far the contacts up to each one reach at most. */
	private readonly reach: Float32Array;

	/** The contacts come in the order in which they begin. */
	constructor(readonly list: Contact[]) {
		let most = -Infinity;
		this.reach = Float32Array.from(list, (c) => (most = Math.max(most, c.t1)));
	}

	/** The first contact that reaches as far as `s`; those before it lie behind. */
	from(s: number): number {
		let [low, high] = [0, this.reach.length];
		while (low < high) {
			const mid = (low + high) >> 1;
			if (this.reach[mid]! < s) low = mid + 1;
			else high = mid;
		}
		return low;
	}
}
