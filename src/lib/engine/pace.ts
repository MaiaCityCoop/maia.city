// 60 pictures a second come before all effects: a device whose GPU is too slow for a look first
// draws fewer pixels, then leaves out its passes, the highest level first. Once it keeps up they
// come back one by one: a slow start must not cost a film its lens and its mirrors to the end.

/** Every pass is drawn. */
export const ALL = 3;
/** Too slow is when two pictures of 90 come late and it is the GPU that takes the time. A middle
 * would hide it: a GPU at 17 ms has nearly all on time and drops one every second, which is seen.
 * Twice in a row, or it was a stumble: the start, a phone that is turned. */
const SLOW = { pictures: 90, late: 20, share: 0.02, gpu: 15 };
/** Where nearly all are late, half as many pictures say so too. */
const PLAIN = SLOW.pictures / 2;
/** So many times 90 pictures on time before one more is tried; twice as many each time it fails. */
const CALM = { first: 6, most: 96 };
const middle = (all: number[]) => all.toSorted((a, b) => a - b)[all.length >> 1] ?? 0;

/** What a scene needs that is too much even without the passes: this share of the pixels each way. */
const SHARES = [1, 0.8, 0.64, 0.5, 0.4];
/** The passes come and go slowly, the pixels at once: a film shows such a scene for seconds only. After
 * so many pictures it is known what one takes; the first after a change were begun before it. */
const FEW = { late: 16, pictures: 5, begun: 2, aim: 14, back: 11, calm: 45 };

/** What a device could keep up with the last time: its level, or nothing if that was all. */
export type Memory = { read(): string | null; write(now: string): void };

const KEY = 'maia-pace';
/** This browser's. */
export const memory: Memory = {
	read() {
		try {
			return localStorage.getItem(KEY);
		} catch {
			return null; // Private mode: it is learned anew.
		}
	},
	write(now) {
		try {
			localStorage.setItem(KEY, now);
		} catch {
			// Private mode: nothing is kept, and it is learned anew.
		}
	}
};

export class Pace {
	level = ALL;
	/** Every pixel of the screen; otherwise at most two for each of the page's. */
	fine = true;
	#before = false;
	#calm = 0;
	#wait = CALM.first;
	#tried = false;
	#told: { picture: number[]; gpu: number[] } = { picture: [], gpu: [] };
	#share = 0;
	#light = 0;
	#took: number[] = [];
	#memory?: Memory;

	/** Begins where the device was the last time: learning it anew costs a film its first seconds. */
	constructor(memory?: Memory) {
		this.#memory = memory;
		const kept = memory?.read() ?? '';
		if (!/^[0-3]$/.test(kept)) return;
		[this.level, this.fine] = [Number(kept), false];
	}
	/** The share of its pixels a picture has, each way. */
	get share() {
		return SHARES[this.#share];
	}
	/** For a film that is saved: it may take as long as it takes, and leaves nothing out. */
	static whole() {
		const pace = new Pace();
		pace.tell = () => {};
		return pace;
	}
	#keep() {
		this.#memory?.write(this.fine ? '' : String(this.level));
	}

	/** Milliseconds between two pictures, or until the GPU was done with one. */
	tell(kind: 'picture' | 'gpu', ms: number) {
		if (kind === 'gpu') this.#pixels(ms);
		const { picture, gpu } = this.#told;
		this.#told[kind].push(ms);
		const plain = picture.length === PLAIN && middle(picture) > SLOW.late && middle(gpu) > SLOW.gpu;
		if (picture.length < SLOW.pictures && !plain) return;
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
	/** How long it takes goes with the number of pixels: so few that it is on time, in one step. */
	#pixels(ms: number) {
		this.#took.push(ms);
		if (this.#took.length < FEW.begun + FEW.pictures) return;
		this.#took = this.#took.slice(-FEW.begun - FEW.pictures);
		const took = middle(this.#took.slice(FEW.begun));
		const at = (n: number) => took * (SHARES[n] / this.share) ** 2;
		if (took > FEW.late) {
			this.#light = 0;
			if (this.level > 0) {
				if (took < SLOW.late * 1.5) return;
				[this.level, this.fine] = [0, false];
				this.#keep();
			} else if (this.#share < SHARES.length - 1) {
				const fits = SHARES.findIndex((_, n) => n > this.#share && at(n) <= FEW.aim);
				this.#share = fits < 0 ? SHARES.length - 1 : fits;
			} else return;
			this.#took = [];
		} else if (this.#share > 0 && at(this.#share - 1) <= FEW.back) {
			if (++this.#light < FEW.calm) return;
			this.#share--;
			[this.#light, this.#took] = [0, []];
		} else this.#light = 0;
	}
	#less() {
		if (this.fine) this.fine = false;
		else if (this.level > 0) this.level--;
		// Only what was tried and failed makes it wait longer.
		if (this.#tried) this.#wait = Math.min(this.#wait * 2, CALM.most);
		[this.#tried, this.#calm] = [false, 0];
		this.#keep();
	}
	#more() {
		this.#calm = 0;
		if (this.#share > 0) return;
		if (this.level === ALL && this.fine) return;
		if (this.level < ALL) this.level++;
		else this.fine = true;
		this.#tried = true;
		this.#keep();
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
 * `share` of them each way where a scene is too much. Even both ways, so that a pass at half the
 * size lies on whole pixels. */
export function pixels(
	shown: Size,
	ratio: number,
	most?: Size,
	fine = false,
	share = 1
): [number, number] {
	const dense = fine && most ? ratio : Math.min(ratio, 2);
	const fits = most ? Math.min(dense, most[0] / shown[0], most[1] / shown[1]) : dense;
	return shrunk(shown, fits * share);
}
/** That share of a size each way. */
export function shrunk([w, h]: Size, share: number): [number, number] {
	const of = (n: number) => Math.max(Math.round((n * share) / 2), 1) * 2;
	return [of(w), of(h)];
}
