// A film goes on once the video in view is where the film is. A film that begins again with a clip
// sends it from its end back to its beginning, and a browser takes half a second for that: without
// this the film ran on beside a picture that stood.

/** Milliseconds a film stands for a video at the most. */
const PATIENCE = 1_500;

export class Arriving {
	#given: ReturnType<typeof setTimeout> | undefined;
	#held = false;

	/** `hold` stops the film, and lets it go on. */
	constructor(
		private hold: (is: boolean) => void,
		private patience = PATIENCE
	) {}

	/** Call with every picture: whether the video, in view and to run, is on its way to its place. */
	on(way: boolean) {
		if (!way) return this.end();
		// Waited for in vain, it is not waited for again until it was there.
		if (this.#held) return;
		this.#held = true;
		this.hold(true);
		this.#given = setTimeout(() => this.hold(false), this.patience);
	}
	/** It is there, or gone. */
	end() {
		if (!this.#held) return;
		this.#held = false;
		clearTimeout(this.#given);
		this.hold(false);
	}
}
