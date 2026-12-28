// Brings the parts of the city to somebody who is already looking at it. A part is built in its
// turn, moves for one frame unseen, is compiled and sent to the card, and only then it is shown, so
// that the picture never stops for it. For a film nobody looks on: there all is done at once.
import type { Object3D } from 'three';
import type { Frame, Part } from '../part';
import type { Ahead } from './ahead';
import { carry, FULL } from './carry';
import { Queue, type Work, whilst } from './queue';

/** Milliseconds of a frame that may go into what is not seen yet. */
export const SPARE = 4;
/** While the city grows nobody can move in it, and waiting is all there is to do. Then a picture and
 * the work after it may take so long together: a screen shows thirty of them in a second, and what
 * the last piece takes too long fits in as well. */
const GROWING = 26;
/** A frame longer than this shows a slow machine: there half of the time goes into the rest of the
 * city, up to the longest wait one may ask for, or nobody would ever see it stand. */
const SLOW = 50;
const LONGEST = 500;
/** Frames this long are no moving picture any more. As long as nobody can move, three quarters of the
 * time go into the city there, with a sign of life after `SILENT` at the latest. */
const STILL = 1000;
const SILENT = 10_000;
/** A phone draws seldom while the city grows: two or three pictures a second are a sign of life, and
 * the rest of its time goes into the city. */
const SELDOM = 400;
/** Milliseconds it gets after each part, so that the browser can clear away what building it has left
 * behind. Without them the rubbish of one part still lies there when the next one makes its own. */
const CLEARS = 100;
const isSmall = () => carry.side < FULL.side;
/** While the page lies behind another one it draws no frames; then the work goes on by the clock. */
const BEHIND = { every: 100, ms: 60 };

/** What the page gives to whoever builds on it: time beside the picture, and the way to the card. */
export type Road = {
	/** Works a job off, a few milliseconds a frame; the promise is kept when it is over. */
	turn(work: Iterator<unknown>): Promise<void>;
	/** Compiles what hangs on an object and sends it to the card, a mesh at a time. `still` is asked
	 * before every step: sent after it was given up, it would lie on the card for good. */
	ready(object: Object3D, still: () => boolean): Promise<void>;
};

type Making<T> = T | Promise<T> | Generator<unknown, T>;

/** A job of one piece. */
const once = (work: () => void): Work => ({
	next: () => {
		work();
		return { done: true, value: undefined };
	}
});

const isWork = <T>(it: Making<T>): it is Generator<unknown, T> =>
	typeof (it as Partial<Generator>)?.next === 'function';

export class Arrival {
	readonly queue: Queue;
	private readonly unseen = new Set<Object3D>();
	/** Built and not on their way to the card yet, and the ways there that are not over. */
	private readonly idle = new Set<Object3D>();
	private readonly going = new Set<Promise<void>>();
	private frame?: Frame;
	private behind?: ReturnType<typeof setInterval>;
	/** When this frame began, when the last work was over, and until when there is time for more. */
	private began = 0;
	private last = Number.NaN;
	private until = 0;
	/** Milliseconds from there to the end of the next picture, one frame ago. */
	private before = 0;
	/** Whatever the machine: no more than this in one frame. */
	private most = Infinity;
	/** Whether somebody is on the move in a city that is still coming; undefined while nobody can. */
	stirs?: boolean;

	constructor(
		private readonly ahead: Pick<Ahead, 'compile' | 'send'>,
		private readonly clock: () => number = () => performance.now()
	) {
		this.queue = new Queue(clock);
	}

	/** The way of whatever comes and goes later (stream/sites.ts). It waits for nothing but its own
	 * milliseconds, and all of it goes to the card, however far away it stands. */
	readonly road: Road = {
		turn: (work) => this.queue.add(work, 2),
		ready: async (object, still) => {
			await this.ahead.compile(object);
			await this.queue.add(whilst(still, this.ahead.send(object, Infinity)), 1);
		}
	};

	/** Whether somebody looks on, and everything has to come in pieces. */
	get watched(): boolean {
		return this.behind !== undefined;
	}

	/** Somebody looks on from now. `most` milliseconds of a frame may go into the work, if the picture
	 * is not to halt for longer. */
	begin(most = Infinity): void {
		this.most = most;
		this.behind = setInterval(() => {
			if (globalThis.document?.hidden) this.queue.work(BEHIND.ms);
		}, BEHIND.every);
	}

	end(): void {
		clearInterval(this.behind);
		this.behind = undefined;
		this.most = Infinity;
	}

	/** Keeps a new part out of sight until `show` says that it is ready. */
	hide(object: Object3D): void {
		if (!this.watched) return;
		this.unseen.add(object);
		this.idle.add(object);
	}

	hides(object: Object3D): boolean {
		return this.unseen.has(object);
	}

	/** Builds something after a frame, piece by piece if it is a generator; without onlookers now. */
	async turn<T>(work: () => Making<T>): Promise<T> {
		let made: T | Promise<T> | undefined;
		function* pieces(): Generator<unknown, void> {
			const making = work();
			made = isWork<T>(making) ? yield* making : making;
		}
		if (this.watched && isSmall()) await this.settled();
		if (this.watched) await this.ask(pieces(), 1);
		else for (const _ of pieces());
		if (this.watched && isSmall()) await new Promise((done) => setTimeout(done, CLEARS));
		return made as T;
	}

	/** On a phone nothing is built before the last part has gone to the card and its numbers have left
	 * the page: whatever waits here lies there at its full size. */
	private async settled(): Promise<void> {
		for (const object of this.idle) void this.ready(object).catch(() => {}); // `show` tells of it.
		while (this.going.size) await Promise.allSettled(this.going);
	}

	/** Gets parts ready and shows all of them in one and the same frame. */
	async show(parts: readonly Part[]): Promise<void> {
		if (!this.watched) return;
		for (const { object } of parts) this.idle.delete(object);
		await this.under(
			Promise.all(
				parts.map(async (part) => {
					// What a part draws, and with which material, is often decided in its first frame.
					await this.ask(once(() => this.frame && part.update(this.frame)));
					await this.ready(part.object);
				})
			)
		);
		for (const { object } of parts) this.unseen.delete(object);
	}

	/** Compiles all that hangs on an object and sends it to the card. */
	async ready(object: Object3D): Promise<void> {
		if (!this.watched) return;
		this.idle.delete(object);
		await this.under(this.ahead.compile(object).then(() => this.ask(this.ahead.send(object))));
	}

	/** Remembers what is on its way until it is over. */
	private async under(way: Promise<unknown>): Promise<void> {
		const over = way.then(() => {});
		this.going.add(over);
		try {
			await over;
		} finally {
			this.going.delete(over);
		}
	}

	/** Asks for a job. Where the last frame has time left, because nothing was there to do, it does
	 * not wait for the next one: on a slow machine that would come seconds later. */
	private ask(work: Work, rank?: number): Promise<void> {
		const done = this.queue.add(work, rank);
		queueMicrotask(() => {
			const left = this.until - this.clock();
			if (!this.watched || !(left > 0)) return;
			this.queue.work(left);
			this.last = this.clock();
		});
		return done;
	}

	/** To be called at the beginning of every frame. */
	start(): void {
		this.began = this.clock();
	}

	/** To be called at the end of every frame; `spent` are the milliseconds that what streams has had
	 * of it already (stream/keeper.ts): the two share one allowance. */
	step(frame: Frame, spent = 0): void {
		this.frame = frame;
		const now = this.clock();
		const gap = now - this.last;
		const left = Math.max(this.share(gap, now - this.began) - spent, 0);
		const share = Math.min(left, this.halt(gap));
		this.until = now + share;
		this.before = gap;
		this.queue.work(share);
		this.last = this.clock();
	}

	/** How long the picture may halt for the work. Where one takes longer than that anyway, as long
	 * again: a slow machine would draw many times over before the work is done. */
	private halt(gap: number): number {
		return Math.max(this.most, Math.min(gap, this.before) || 0);
	}

	/** Milliseconds for what is still to come, after a frame that took `own` to draw and was over
	 * `gap` after the last work. */
	private share(gap: number, own: number): number {
		if (!this.watched) return gap > SLOW ? Math.min(gap / 2, LONGEST) : SPARE;
		// Whoever walks has the picture first, and the city what is left; whoever rests gives it more.
		if (this.stirs !== undefined) {
			if (gap > SLOW) return Math.min(gap / 2, LONGEST);
			return this.stirs ? SPARE : Math.max(GROWING - own, SPARE);
		}
		// One late frame alone, for a shader or a large picture, is no slow machine.
		const slow = Math.min(gap, this.before);
		if (slow > SLOW) return Math.min(slow > STILL ? slow * 3 : slow, SILENT);
		return isSmall() ? SELDOM : Math.max(GROWING - own, SPARE);
	}
}
