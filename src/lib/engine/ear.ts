// The browser's sound, one for the page. It gives none before a hand has touched the page, takes it
// away when something else sounds, and now and then says it runs while it stands. So every touch
// wakes it, and whoever plays first asks whether it really runs.

type Opened = AudioContext;

/** Milliseconds: how long a touch may take to be heard, how long headphones then may take until time
 * passes (wireless ones need seconds), and how often to look. */
const PATIENCE = 800;
const BEGINS = 5_000;
const LOOK = 20;
const later = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export class Ear {
	#open: () => Opened;
	#begins: number;
	#context: Opened | undefined;
	#waking: Promise<boolean> | undefined;

	constructor(open: () => Opened, begins = BEGINS) {
		this.#open = open;
		this.#begins = begins;
	}
	get context(): Opened {
		if (!this.#context || this.#context.state === 'closed') this.#context = this.#open();
		return this.#context;
	}

	/** Call it in a touch: only that opens the sound. Answers whether time passes in it now. */
	wake(): Promise<boolean> {
		// Asked at once, not after an await: a browser forgets the touch. Its no is no error: whether
		// it runs is looked at below.
		if (this.context.state !== 'running') this.context.resume().catch(() => {});
		if (this.#waking) return this.#waking;
		const waking = this.#runs().finally(() => {
			if (this.#waking === waking) this.#waking = undefined;
		});
		this.#waking = waking;
		return waking;
	}
	async #runs() {
		const context = this.context;
		const from = context.currentTime;
		const asked = performance.now();
		const waited = () => performance.now() - asked;
		while (waited() < (context.state === 'running' ? this.#begins : PATIENCE)) {
			if (context.state === 'running' && context.currentTime > from) return true;
			await later(LOOK);
		}
		// It says it runs and stands: this one is lost, the next touch opens another.
		if (context.state === 'running') this.lost(context);
		return false;
	}
	/** Another one at once, for who is in a touch: one that has stood may have fallen silent without
	 * saying so. */
	fresh() {
		if (!this.#context) return;
		this.lost(this.#context);
		this.#waking = undefined;
	}
	/** It gives nothing to hear: the next touch opens another. */
	lost(context: Opened) {
		if (context !== this.#context) return;
		this.#context = undefined;
		// Nobody has it any more: whether it still closes changes nothing.
		context.close().catch(() => {});
	}
}
