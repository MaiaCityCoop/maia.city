// What sounds in a film, played beside its picture. The picture's clock leads. A sound is never
// stretched: it starts at its place, and only when the two are far apart does it start anew.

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

/** Seconds. Closer than NEAR the two are together; further than FAR the sound starts anew. */
const NEAR = 0.04;
const FAR = 0.25;
/** The longest stall after which the picture catches up with a sound that went on. */
const STALL = 10;
/** Seconds the film goes on beside a sound that stands before that one counts as lost. */
const DEAF = 1;
/** Seconds between two looks at what is heard. */
const LISTEN = 0.5;
/** So many looks one after the other at nothing at all, not even a hiss, while something should
 * sound: then its output is lost, though its clock runs. */
const NOTHING = 4;
/** Going silent at once would click. */
const SOFT = 0.02;

type Playing = { from: number; at: number; gain: GainNode; sources: AudioBufferSourceNode[] };

export class Player {
	#context: AudioContext;
	#cues: Cue[] = [];
	#sounds = new Map<string, AudioBuffer>();
	#playing: Playing | null = null;
	#ears: AnalyserNode;
	#wave = new Float32Array(2048);
	#looked = 0;
	/** When the sound's own clock last moved, and where the film was then. */
	#beat = { time: -1, second: 0 };
	#second = 0;
	#nothing = 0;
	/** Nothing is heard although it says it runs: its clock stands, or it gives only silence. */
	deaf = false;
	/** For who asks how it went: how often it began, and the loudest that came out (1 is full). */
	starts = 0;
	peak = 0;

	constructor(context: AudioContext) {
		this.#context = context;
		this.#ears = context.createAnalyser();
		this.#ears.fftSize = this.#wave.length;
		this.#ears.connect(context.destination);
	}
	get state(): string {
		return this.#context.state;
	}
	/** What there is to play. A sound that has not arrived is left out. */
	has(cues: Cue[], sounds: Map<string, AudioBuffer>) {
		this.stop();
		this.#cues = cues;
		this.#sounds = sounds;
	}

	get playing() {
		return this.#playing !== null;
	}
	/** Call for every picture. Answers how many seconds the sound is ahead of it, 0 if that is
	 * nothing to speak of. */
	follow(second: number, moving: boolean): number {
		const { state, currentTime } = this.#context;
		if (!moving || !this.#cues.length || state !== 'running') {
			this.stop();
			return 0;
		}
		this.#listen(second, currentTime);
		// Starting anew does not help a clock that stands.
		if (this.#playing && currentTime === this.#beat.time && second !== this.#beat.second) return 0;
		const now = this.#playing;
		const ahead = now ? now.from + currentTime - now.at - second : Infinity;
		if (Math.abs(ahead) > FAR) {
			this.stop();
			this.#start(second);
			return 0;
		}
		return Math.abs(ahead) > NEAR ? ahead : 0;
	}

	#listen(second: number, time: number) {
		const goes = Math.abs(second - this.#second) > FAR;
		this.#second = second;
		if (goes || time !== this.#beat.time) this.#beat = { time, second };
		const stands = Math.abs(second - this.#beat.second) > DEAF;
		this.#look(second, time);
		this.deaf = stands || this.#nothing >= NOTHING;
	}
	#look(second: number, time: number) {
		if (!this.#playing || Math.abs(time - this.#looked) < LISTEN) return;
		this.#looked = time;
		this.#ears.getFloatTimeDomainData(this.#wave);
		const loud = this.#wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
		this.peak = Math.max(this.peak, loud);
		const due = this.#cues.some(
			(c) =>
				c.volume && this.#sounds.has(c.sound) && second > c.at + LISTEN && second < c.at + c.seconds
		);
		this.#nothing = due && loud === 0 ? this.#nothing + 1 : 0;
	}
	#start(second: number) {
		this.starts++;
		this.#nothing = 0;
		const { currentTime, outputLatency = 0 } = this.#context;
		const gain = this.#context.createGain();
		gain.connect(this.#ears);
		// Headphones are late by what they say: the sound starts that much further on.
		const from = second + outputLatency;
		const sources = this.#cues.flatMap((cue) => this.#cue(cue, from, gain) ?? []);
		this.#playing = { from: second, at: currentTime, gain, sources };
	}
	#cue(cue: Cue, from: number, into: GainNode) {
		const buffer = this.#sounds.get(cue.sound);
		const gone = Math.max(from - cue.at, 0);
		if (!buffer || gone >= cue.seconds) return null;
		const begins = this.#context.currentTime + Math.max(cue.at - from, 0);
		const source = this.#context.createBufferSource();
		const gain = this.#context.createGain();
		source.buffer = buffer;
		source.connect(gain);
		gain.connect(into);
		gain.gain.setValueAtTime(loudness(cue, gone), begins);
		for (const t of [cue.in, cue.seconds - cue.out, cue.seconds])
			if (t > gone) gain.gain.linearRampToValueAtTime(loudness(cue, t), begins + t - gone);
		source.start(begins, cue.skip + gone, cue.seconds - gone);
		return source;
	}

	stop() {
		if (!this.#playing) return;
		const { gain, sources } = this.#playing;
		this.#playing = null;
		const now = this.#context.currentTime;
		gain.gain.setValueAtTime(1, now);
		gain.gain.linearRampToValueAtTime(0, now + SOFT);
		for (const source of sources) source.stop(now + SOFT);
	}
}

/** The picture's next second. With sound it keeps up with it, and leaves pictures out if it must;
 * without, it goes on where it was held up. What is still between the two goes away over a second or
 * two: nobody sees that, and everybody would hear the opposite. */
export function stepped(
	second: number,
	passed: number,
	moving: boolean,
	sound: Pick<Player, 'playing' | 'follow'> | null
): number {
	const next = second + (moving ? Math.min(passed, sound?.playing ? STALL : 0.1) : 0);
	return next + (sound?.follow(next, moving) ?? 0) * 0.02;
}
