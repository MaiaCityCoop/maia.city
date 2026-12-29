// What sounds in a film, played beside its picture. The picture's clock leads. A sound is never
// stretched: it starts at its place, and only when the two are far apart does it start anew.
import type { SoundLane } from '../../../api/shared';
import { type Shot, startsOf } from './film';

/** One sound in a shot, in seconds from the shot's beginning. */
export type Sound = {
	id: string;
	lane: SoundLane;
	/** The hash it is kept under. */
	sound: string;
	title: string;
	at: number;
	seconds: number;
	skip?: number;
	volume?: number;
	in?: number;
	out?: number;
};
/** The same in the film's seconds. */
export type Cue = Required<Omit<Sound, 'id' | 'lane' | 'title'>>;

export function cuesOf(shots: readonly Shot[]): Cue[] {
	const starts = startsOf(shots);
	return shots.flatMap((shot, i) =>
		(shot.sounds ?? []).map(({ sound, at, seconds, ...how }) => ({
			...{ sound, seconds, at: starts[i] + at },
			...{ skip: how.skip ?? 0, volume: how.volume ?? 1, in: how.in ?? 0, out: how.out ?? 0 }
		}))
	);
}

/** How loud a cue is, `t` seconds after it began. */
export function loudness({ volume, seconds, ...cue }: Cue, t: number): number {
	const comes = cue.in > 0 ? t / cue.in : 1;
	const goes = cue.out > 0 ? (seconds - t) / cue.out : 1;
	return volume * Math.max(Math.min(comes, goes, 1), 0);
}

/** Seconds. Closer than NEAR the two are together; further than FAR the sound starts anew. */
const NEAR = 0.04;
const FAR = 0.25;
/** Going silent at once would click. */
const SOFT = 0.02;

type Playing = { from: number; at: number; gain: GainNode; sources: AudioBufferSourceNode[] };

export class Player {
	#context: AudioContext;
	#cues: Cue[] = [];
	#sounds = new Map<string, AudioBuffer>();
	#playing: Playing | null = null;

	constructor(context: AudioContext) {
		this.#context = context;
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
		const now = this.#playing;
		const ahead = now ? now.from + currentTime - now.at - second : Infinity;
		if (Math.abs(ahead) > FAR) {
			this.stop();
			this.#start(second);
			return 0;
		}
		return Math.abs(ahead) > NEAR ? ahead : 0;
	}

	#start(second: number) {
		const { currentTime, destination, outputLatency = 0 } = this.#context;
		const gain = this.#context.createGain();
		gain.connect(destination);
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
	const next = second + (moving ? Math.min(passed, sound?.playing ? 1 : 0.1) : 0);
	return next + (sound?.follow(next, moving) ?? 0) * 0.02;
}
