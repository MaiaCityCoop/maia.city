// One media element that plays a finished track beside the picture, as a browser plays any film: it
// goes on through a change of headphones or a sleep, where a page's own sound may fall silent.

/** Seconds. A track nobody hears yet goes to the film's second at once when further off. */
const FAR = 0.25;
/** Seconds within which somebody who went elsewhere in the film is still where they were. */
const HERE = 0.04;
/** Seconds. The picture stands for a sound that falls behind: one so far back began anew by itself. */
const LOST = 2;
/** Seconds. So close before its end a track is over. */
const END = 0.05;
/** Milliseconds in which time must pass in a track that plays; then it is opened anew. */
const STANDS = 1_500;
/** Milliseconds between two tries to begin. */
const AGAIN = 500;

export type Element = Pick<
	HTMLAudioElement,
	'src' | 'currentTime' | 'duration' | 'paused' | 'ended' | 'seeking' | 'muted' | 'play' | 'pause'
> & { load(): void };

export class Deck {
	readonly #el: Element;
	readonly #now: () => number;
	/** Seconds that the track reaches; 0: there is none. */
	reach = 0;
	/** The browser wants a touch first. */
	blocked = false;
	/** It says it plays and no time passes: it was opened anew for that. */
	deaf = false;
	starts = 0;
	/** How often it was sent to another second while it was heard: each time is a gap in the sound. */
	jumps = 0;
	#plays = false;
	#asked = Number.NEGATIVE_INFINITY;
	#moved = { time: -1, at: 0 };
	/** Where it was sent, until time passes there. */
	#sent: number | null = null;

	constructor(el: Element, now: () => number = () => performance.now()) {
		this.#el = el;
		this.#now = now;
	}
	set muted(is: boolean) {
		this.#el.muted = is;
	}
	/** Whether it has something for this second. */
	has(second: number) {
		return second < this.reach - END;
	}
	/** Time passes in it, or did a moment ago. */
	get sounds() {
		return this.#plays && this.#sent === null;
	}
	take(url: string, reach: number) {
		this.stop();
		this.#el.src = url;
		this.reach = reach;
	}
	/** Within a touch: after it this element may begin whenever it likes. */
	touched(silence: string) {
		this.blocked = false;
		this.#asked = Number.NEGATIVE_INFINITY;
		if (this.#plays) return;
		if (!this.reach) this.#el.src = silence;
		// Paused at once: that it did not play is what was asked for.
		this.#el.play().catch(() => {});
		this.#el.pause();
	}
	/** Something else has paused it: a key for media, a call, headphones that were taken off. */
	get halted() {
		return this.sounds && this.#el.paused && !this.#el.ended;
	}

	/** Call for every picture. Seconds that it is ahead of the film, null while it is not heard. One
	 * that is heard is sent elsewhere only when somebody `went` there in the film: each time cuts the
	 * sound, and a browser that is late once is late again after it. What drifts, the picture makes up
	 * for. One that nobody hears yet, `unheard`, is brought to the film. */
	keep(second: number, went = false, unheard = false): number | null {
		const el = this.#el;
		if (this.blocked || !this.has(second)) {
			this.stop();
			return null;
		}
		if (!this.#plays || el.paused) return this.#begin(second);
		if (went && Math.abs((this.#sent ?? el.currentTime) - second) > HERE) {
			if (this.sounds) this.jumps++;
			this.#send(second);
			return null;
		}
		const { currentTime: time } = el;
		const now = this.#now();
		if (time !== this.#moved.time) {
			const goes = !el.seeking && this.#moved.time >= 0 && time > this.#moved.time;
			this.#moved = { time, at: now };
			if (goes && this.#sent !== null && time >= this.#sent) {
				this.#sent = null;
				this.deaf = false;
			}
		} else if (now - this.#moved.at > STANDS) return this.#anew(second);
		if (this.#sent !== null) return null;
		if (second - time > LOST) this.jumps++;
		else if (!unheard || Math.abs(time - second) <= FAR) return time - second;
		this.#send(second);
		return null;
	}
	#send(second: number) {
		this.#el.currentTime = second;
		this.#sent = second;
		this.#moved = { time: -1, at: this.#now() };
	}
	#begin(second: number) {
		if (this.#now() - this.#asked < AGAIN) return null;
		if (!this.#plays) this.starts++;
		this.#plays = true;
		this.#asked = this.#now();
		this.#send(second);
		this.#el.play().catch((e: Error) => {
			if (e.name === 'NotAllowedError') this.blocked = true;
		});
		return null;
	}
	#anew(second: number) {
		this.deaf = true;
		this.stop();
		this.#el.load();
		return this.#begin(second);
	}
	stop() {
		if (!this.#plays) return;
		this.#plays = false;
		this.#sent = null;
		this.#asked = Number.NEGATIVE_INFINITY;
		this.#el.pause();
	}
}
