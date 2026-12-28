// Another season, or the first drops: everybody at a place changes clothes, a hundred at a time in
// each frame. All of them at once held a phone up for a third of a second.
import type { Frame } from '../part';
import type { Outfits } from '../people/near';

export class Dressing {
	private work?: Generator<void, Outfits>;
	private last = -9;

	/** What is asked for last counts: whoever was changing begins anew. */
	begin(work: Generator<void, Outfits>): void {
		this.work = work;
	}

	/** What everybody wears, in the frame in which the last one is dressed. */
	step({ dt, time }: Pick<Frame, 'dt' | 'time'>): Outfits | undefined {
		// Two pictures of one moment, or a leap in time, are a film's cut: there nobody may wait.
		const cut = !dt || Math.abs(time - this.last) > 0.5;
		this.last = time;
		while (this.work) {
			const { done, value } = this.work.next();
			if (done) {
				this.work = undefined;
				return value;
			}
			if (!cut) return undefined;
		}
		return undefined;
	}
}
