// How long one worker may take for an answer. It works through what it is asked one after the other,
// so the time of each begins when the one before it is answered, not when it was asked.
export class Patience {
	#timer: ReturnType<typeof setTimeout> | undefined;
	#open = 0;
	constructor(
		private readonly ms: number,
		private readonly late: () => void
	) {}
	#begin() {
		clearTimeout(this.#timer);
		if (!this.#open) return;
		this.#timer = setTimeout(() => {
			this.end();
			this.late();
		}, this.ms);
	}
	asked() {
		if (++this.#open === 1) this.#begin();
	}
	answered() {
		this.#open = Math.max(this.#open - 1, 0);
		this.#begin();
	}
	/** The worker is ended, and with it all that it was asked. */
	end() {
		this.#open = 0;
		clearTimeout(this.#timer);
	}
}
