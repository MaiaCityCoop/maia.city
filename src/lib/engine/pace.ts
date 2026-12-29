// 60 pictures a second come before all effects: a device whose GPU is too slow for a look leaves out
// its passes, the highest level first.

/** Every pass is drawn. */
export const ALL = 3;
/** Too slow is when both the pictures come late and it is the GPU that takes the time. */
const SLOW = { pictures: 90, late: 20, gpu: 15 };
const middle = (all: number[]) => all.toSorted((a, b) => a - b)[all.length >> 1] ?? 0;

export class Pace {
	level = ALL;
	#told: { picture: number[]; gpu: number[] } = { picture: [], gpu: [] };

	/** Milliseconds between two pictures, or until the GPU was done with one. */
	tell(kind: 'picture' | 'gpu', ms: number) {
		const { picture, gpu } = this.#told;
		this.#told[kind].push(ms);
		if (picture.length < SLOW.pictures) return;
		if (this.level > 0 && middle(picture) > SLOW.late && middle(gpu) > SLOW.gpu) this.level--;
		this.#told = { picture: [], gpu: [] };
	}
}
