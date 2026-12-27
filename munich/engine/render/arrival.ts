// Brings the parts of the city to somebody who is already looking at it. A part is built in its
// turn, moves for one frame unseen, is compiled and sent to the card, and only then it is shown, so
// that the picture never stops for it. For a film nobody looks on: there all is done at once.
import type { Object3D } from 'three';
import type { Frame, Part } from '../part';
import type { Ahead } from './ahead';
import { Queue, type Work } from './queue';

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
/** While the page lies behind another one it draws no frames; then the work goes on by the clock. */
const BEHIND = { every: 100, ms: 60 };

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
	private frame?: Frame;
	private behind?: ReturnType<typeof setInterval>;
	/** When this frame began, when the last work was over, and until when there is time for more. */
	private began = 0;
	private last = Number.NaN;
	private until = 0;
	/** Milliseconds from there to the end of the next picture, one frame ago. */
	private before = 0;

	constructor(
		private readonly ahead: Pick<Ahead, 'compile' | 'send'>,
		private readonly clock: () => number = () => performance.now()
	) {
		this.queue = new Queue(clock);
	}

	/** Whether somebody looks on, and everything has to come in pieces. */
	get watched(): boolean {
		return this.behind !== undefined;
	}

	begin(): void {
		this.behind = setInterval(() => {
			if (globalThis.document?.hidden) this.queue.work(BEHIND.ms);
		}, BEHIND.every);
	}

	end(): void {
		clearInterval(this.behind);
		this.behind = undefined;
	}

	/** Keeps a new part out of sight until `show` says that it is ready. */
	hide(object: Object3D): void {
		if (this.watched) this.unseen.add(object);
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
		if (this.watched) await this.ask(pieces(), 1);
		else for (const _ of pieces());
		return made as T;
	}

	/** Gets parts ready and shows all of them in one and the same frame. */
	async show(parts: readonly Part[]): Promise<void> {
		if (!this.watched) return;
		await Promise.all(
			parts.map(async (part) => {
				// What a part draws, and with which material, is often decided in its first frame.
				await this.ask(once(() => this.frame && part.update(this.frame)));
				await this.ready(part.object);
			})
		);
		for (const { object } of parts) this.unseen.delete(object);
	}

	/** Compiles all that hangs on an object and sends it to the card. */
	async ready(object: Object3D): Promise<void> {
		if (!this.watched) return;
		await this.ahead.compile(object);
		await this.ask(this.ahead.send(object));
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

	/** To be called at the end of every frame. */
	step(frame: Frame): void {
		this.frame = frame;
		const now = this.clock();
		const gap = now - this.last;
		const share = this.share(gap, now - this.began);
		this.until = now + share;
		this.before = gap;
		this.queue.work(share);
		this.last = this.clock();
	}

	/** Milliseconds for what is still to come, after a frame that took `own` to draw and was over
	 * `gap` after the last work. */
	private share(gap: number, own: number): number {
		if (!this.watched) return gap > SLOW ? Math.min(gap / 2, LONGEST) : SPARE;
		// One late frame alone, for a shader or a large picture, is no slow machine.
		const slow = Math.min(gap, this.before);
		if (slow > SLOW) return Math.min(slow > STILL ? slow * 3 : slow, SILENT);
		return Math.max(GROWING - own, SPARE);
	}
}
