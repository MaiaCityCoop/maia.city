// Everything that can wait goes through one queue, which works a few milliseconds in each frame and
// then lets the picture go on. A job is a generator: between two of its pieces a frame may end.
export type Work = Iterator<unknown>;
type Job = { work: Work; rank: number; done: () => void; failed: (why: unknown) => void };

/** Goes on with a work only for as long as somebody still wants what comes of it. */
export function* whilst(still: () => boolean, work: Work): Generator<void, void> {
	while (still() && !work.next().done) yield;
}

/** Lets a frame end after a long step, and hands on what the step made. */
export function* pause<T>(step: T): Generator<void, T> {
	yield;
	return step;
}

/** What a job makes, for whoever cannot do anything else meanwhile. */
export function made<T>(work: Generator<unknown, T>): T {
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
	}
}

export class Queue {
	private readonly jobs: Job[] = [];

	constructor(private readonly clock: () => number = () => performance.now()) {}

	/** Asks for a job. A smaller rank comes first; with the same rank, whoever asked first. */
	add(work: Work, rank = 0): Promise<void> {
		return new Promise((done, failed) => {
			const later = this.jobs.findIndex((job) => job.rank > rank);
			this.jobs.splice(later < 0 ? this.jobs.length : later, 0, { work, rank, done, failed });
		});
	}

	/** Works until the time is used up, but always one piece; true while something is left. */
	work(ms: number): boolean {
		const end = this.clock() + ms;
		while (this.jobs.length) {
			this.piece(this.jobs[0]!);
			if (this.clock() >= end) break;
		}
		return this.jobs.length > 0;
	}

	/** Does all that is left at once: a film cannot wait. */
	finish(): void {
		while (this.jobs.length) this.piece(this.jobs[0]!);
	}

	private piece(job: Job): void {
		let over = true;
		try {
			over = !!job.work.next().done;
			if (over) job.done();
		} catch (why) {
			job.failed(why);
		}
		if (over) this.jobs.splice(this.jobs.indexOf(job), 1);
	}
}
