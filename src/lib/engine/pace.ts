// 60 pictures a second come before all effects: a device whose GPU is too slow for a look first
// draws fewer pixels, then leaves out its passes, the highest level first. Once it keeps up they
// come back one by one: a slow start must not cost a film its lens and its mirrors to the end.

/** Every pass is drawn. */
export const ALL = 3;
/** Too slow is when two pictures of 90 come late and it is the GPU that takes the time. A middle
 * would hide it: a GPU at 17 ms has nearly all on time and drops one every second, which is seen.
 * Twice in a row, or it was a stumble: the start, a phone that is turned. */
const SLOW = { pictures: 90, late: 20, share: 0.02, gpu: 15 };
/** So many times 90 pictures on time before one more is tried; twice as many each time it fails. */
const CALM = { first: 6, most: 96 };
const middle = (all: number[]) => all.toSorted((a, b) => a - b)[all.length >> 1] ?? 0;

export class Pace {
	level = ALL;
	/** Every pixel of the screen; otherwise at most two for each of the page's. */
	fine = true;
	#before = false;
	#calm = 0;
	#wait = CALM.first;
	#tried = false;
	#told: { picture: number[]; gpu: number[] } = { picture: [], gpu: [] };

	/** Milliseconds between two pictures, or until the GPU was done with one. */
	tell(kind: 'picture' | 'gpu', ms: number) {
		const { picture, gpu } = this.#told;
		this.#told[kind].push(ms);
		if (picture.length < SLOW.pictures) return;
		const late = picture.filter((took) => took > SLOW.late).length / picture.length;
		const slow = late > SLOW.share && middle(gpu) > SLOW.gpu;
		// Nearly all of them late is no stumble.
		const again = slow && (this.#before || middle(picture) > SLOW.late);
		if (again) this.#less();
		else if (slow) this.#calm = 0;
		else if (++this.#calm >= this.#wait) this.#more();
		// After a step down the lighter look gets its own two tries.
		this.#before = slow && !again;
		this.#told = { picture: [], gpu: [] };
	}
	#less() {
		if (this.fine) this.fine = false;
		else if (this.level > 0) this.level--;
		// Only what was tried and failed makes it wait longer.
		if (this.#tried) this.#wait = Math.min(this.#wait * 2, CALM.most);
		[this.#tried, this.#calm] = [false, 0];
	}
	#more() {
		this.#calm = 0;
		if (this.level === ALL && this.fine) return;
		if (this.level < ALL) this.level++;
		else this.fine = true;
		this.#tried = true;
	}
}

/** Pictures given to the GPU and not yet done: one it works on, one that waits. */
const MOST = 2;

/** Nobody else holds back: a page can hand over pictures faster than its GPU makes them, and they
 * then pile up and are shown late and unevenly. */
export class Flight {
	#open = 0;
	#done = 0;

	get full() {
		return this.#open >= MOST;
	}
	/** A picture is handed over. What it answers is called when the GPU is done, and says how long
	 * the GPU took for this one, without the time it waited behind the one before. */
	begin(now: number): (now: number) => number {
		this.#open++;
		return (done) => {
			const took = done - Math.max(now, this.#done);
			this.#open--;
			this.#done = done;
			return took;
		};
	}
}

export type Size = readonly [number, number];
/** How many pixels a picture gets: what its place on the screen shows, two for each of the page's
 * at most, and no more than `most` in its own shape. With a `most`, `fine` is every pixel there is.
 * Even both ways, so that a pass at half the size lies on whole pixels. */
export function pixels(shown: Size, ratio: number, most?: Size, fine = false): [number, number] {
	const dense = fine && most ? ratio : Math.min(ratio, 2);
	const fits = most ? Math.min(dense, most[0] / shown[0], most[1] / shown[1]) : dense;
	const of = (n: number) => Math.max(Math.round((n * fits) / 2), 1) * 2;
	return [of(shown[0]), of(shown[1])];
}

/** The longest side a picture has on a small screen, and on any other. */
const LONGEST = { small: 2048, any: 8192 };

/** All sizes of a photograph, the largest first, down to one pixel. A phone begins with a smaller one:
 * its screen shows no more of it, and it has little memory. */
export function sizes([w, h]: Size, small = false): Size[] {
	let size: [number, number] = [w, h];
	const less = (): [number, number] => [Math.max(size[0] >> 1, 1), Math.max(size[1] >> 1, 1)];
	while (Math.max(...size) > (small ? LONGEST.small : LONGEST.any)) size = less();
	const all = [size];
	while (Math.max(...size) > 1) {
		size = less();
		all.push(size);
	}
	return all;
}
