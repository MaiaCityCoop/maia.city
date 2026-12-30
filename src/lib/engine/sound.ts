// What sounds in a film, played beside its picture. They begin together, and from then on the sound
// leads: it is never stretched, sent or stopped to fit a picture. The picture keeps up with it.
import { Deck, type Element } from './deck';

/** One sound, in the film's seconds: where in it it begins, and how long it comes and goes. */
export type Cue = {
	/** The hash it is kept under. */
	sound: string;
	at: number;
	seconds: number;
	skip: number;
	volume: number;
	in: number;
	out: number;
};

/** How loud a cue is, `t` seconds after it began. */
export function loudness({ volume, seconds, ...cue }: Cue, t: number): number {
	const comes = cue.in > 0 ? t / cue.in : 1;
	const goes = cue.out > 0 ? (seconds - t) / cue.out : 1;
	return volume * Math.max(Math.min(comes, goes, 1), 0);
}

/** Seconds. Closer than NEAR picture and sound are together. */
const NEAR = 0.04;
/** The longest stall after which the picture catches up with a sound that went on. */
const STALL = 10;
/** Milliseconds a picture stands for a sound that is about to begin. */
const HOLD = 1_500;

/** Seconds of the film whose sounds come first, and next; then all the others. */
const STAGES = [10, 45];
/** Milliseconds in which the first of them arrive where the others will not take long either. */
const QUICK = 2_000;
/** How far into the film each of its tracks reaches, one after the other. Mixing beside a film that
 * plays makes a phone drop pictures: so it is one track, there before the film begins, and only
 * where the sounds are slow to arrive (the first took `ms`) is the film not held up for all. */
export function reaches(seconds: number, ms: number): number[] {
	return ms < QUICK ? [seconds] : [...STAGES.filter((s) => s < seconds), seconds];
}

/** Two decks: while one is heard, a longer track gets going on the other and then takes over. */
export class Player {
	#decks: [Deck, Deck];
	#now: () => number;
	#held: number | null = null;
	/** The second deck has a track that is to take over. */
	#next = false;
	/** The browser paused it when it was to be heard: it needs a touch first. */
	#refused = false;
	/** The picture should stand: its sound begins in a moment. */
	begins = false;
	/** It was paused by something else than us. */
	halted = false;

	constructor(open: () => Element, now: () => number = () => performance.now()) {
		this.#now = now;
		this.#decks = [new Deck(open(), now), new Deck(open(), now)];
	}
	get playing() {
		return this.#decks[0].sounds;
	}
	get blocked() {
		return this.#decks[0].blocked;
	}
	get deaf() {
		return this.#decks[0].deaf;
	}
	get starts() {
		return this.#decks[0].starts;
	}
	get jumps() {
		return this.#decks[0].jumps + this.#decks[1].jumps;
	}
	/** Whether the track of now has something for this second. */
	has(second: number) {
		return this.#decks[0].has(second);
	}

	/** A track that reaches so many seconds into the film. */
	take(url: string, reach: number) {
		const [now, other] = this.#decks;
		this.#next = now.sounds;
		this.#refused = false;
		(this.#next ? other : now).take(url, reach);
		other.muted = true;
		now.muted = false;
	}
	/** The film is closed: its track goes with it. */
	empty() {
		this.stop();
		for (const deck of this.#decks) deck.reach = 0;
	}
	touched(silence: string) {
		this.#refused = false;
		for (const deck of this.#decks) deck.touched(silence);
	}
	/** Call for every picture; `went`: somebody has gone to that second. Answers how many seconds the
	 * sound is ahead of it, 0 if that is nothing to speak of. */
	follow(second: number, moving: boolean, went = false): number {
		if (!moving) {
			this.stop();
			return 0;
		}
		this.halted = this.#decks[0].halted;
		if (this.halted) {
			this.stop();
			return 0;
		}
		if (this.#next) this.#over(second, went);
		const [deck] = this.#decks;
		const ahead = deck.keep(second, went);
		const waits = ahead === null && !deck.blocked && this.has(second);
		this.#held = waits ? (this.#held ?? this.#now()) : null;
		this.begins = this.#held !== null && this.#now() - this.#held < HOLD;
		return ahead !== null && Math.abs(ahead) > NEAR ? ahead : 0;
	}
	/** Both play the same: once the new one is heard it takes over, and nobody notices. */
	#over(second: number, went: boolean) {
		const [now, other] = this.#decks;
		if (this.#refused) {
			// The one that plays goes on as far as it reaches; then only a touch helps.
			if (!now.sounds) now.blocked = true;
			return;
		}
		const ready = other.keep(second, went, true);
		if (ready === null && (now.sounds || !other.sounds)) return;
		other.muted = false;
		if (other.halted) {
			other.muted = true;
			other.stop();
			this.#refused = true;
			return;
		}
		now.muted = true;
		now.stop();
		this.#decks = [other, now];
		this.#next = false;
	}
	stop() {
		this.#held = null;
		this.begins = false;
		for (const deck of this.#decks) deck.stop();
		if (!this.#next) return;
		// Nothing is heard: the longer one is the track from here on.
		const [now, other] = this.#decks;
		other.muted = false;
		now.muted = true;
		this.#decks = [other, now];
		this.#next = false;
	}
}

/** Seconds. The picture goes at once to a sound that is further off. */
const APART = 1;
/** What part of what is between them goes away with every picture. */
const LEAN = { near: 0.02, far: 0.06 };

/** The picture's next second. With sound it keeps up with it, and leaves pictures out if it must;
 * without, it goes on where it was held up. What is still between the two goes away over a second or
 * two, and the picture rather stands than goes back: nobody sees that, and everybody would hear the
 * opposite. */
export function stepped(
	second: number,
	passed: number,
	moving: boolean,
	sound: Pick<Player, 'playing' | 'follow' | 'begins'> | null,
	went = false
): number {
	const next = second + (moving ? Math.min(passed, sound?.playing ? STALL : 0.1) : 0);
	const ahead = sound?.follow(next, moving, went) ?? 0;
	if (sound?.begins) return second;
	const off = Math.abs(ahead);
	if (off > APART) return next + ahead;
	return Math.max(next + ahead * (off > 0.25 ? LEAN.far : LEAN.near), second);
}
