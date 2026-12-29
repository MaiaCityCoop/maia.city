// The sound of the film in view: fetched once, played with its clock, and on or off for whoever
// watches. The film waits for it: what sounds at its beginning would only be missed. A film without
// sounds opens nothing.
import { untrack } from 'svelte';
import { blobUrl } from '../blobs';
import type { Trace } from '../../../api/shared';
import { action } from '../data.svelte';
import type { Clock } from './clock.svelte';
import { Ear } from './ear';
import { type Cue, Player } from './sound';

const TOUCHES = ['pointerup', 'click', 'keydown'] as const;
/** Milliseconds a film waits for its sounds; then it begins, and they join it. */
const PATIENCE = 12_000;
const RATE = 48_000;

/** On an iPhone a film sounds as films do, also when the switch at its side is on silent. */
function asFilm() {
	const { audioSession } = navigator as { audioSession?: { type: string } };
	if (audioSession && navigator.maxTouchPoints) audioSession.type = 'playback';
}
/** The page's: a touch in one film counts for the next. */
const ear = new Ear(() => {
	asFilm();
	return new AudioContext();
});
/** What was fetched, by its hash; a sound is the same in every version. */
const kept = new Map<string, AudioBuffer>();

async function fetched(hash: string) {
	if (kept.has(hash)) return;
	const res = await fetch(await blobUrl(hash));
	if (!res.ok) throw new Error(`A sound did not arrive (${res.status})`);
	// Read apart from the page's sound: one that is left while it reads would never answer.
	const reads = new OfflineAudioContext(2, 1, RATE);
	kept.set(hash, await reads.decodeAudioData(await res.arrayBuffer()));
}

/** `key` changes when the film does. */
type Shown = { key: string | undefined; cues: Cue[] };

export class Sounding {
	on = $state(true);
	/** Whether there is anything to hear. */
	some = $state(false);
	/** The browser gives no sound at the moment, though it is on: a touch may bring it. */
	mute = $state(false);
	#clock: Clock;
	#cues: Cue[] = [];
	#player: Player | undefined;
	#context: AudioContext | undefined;

	// One that did not arrive is asked for once more; the others play in any case.
	readonly #fetching = action(async (hashes: string[]) => {
		const all = await Promise.allSettled(hashes.map((h) => fetched(h).catch(() => fetched(h))));
		const lost = all.find((r) => r.status === 'rejected');
		if (lost) throw lost.reason;
	});
	readonly error = $derived(this.#fetching.error);

	get playing() {
		return this.#player?.playing ?? false;
	}
	follow(second: number, moving: boolean) {
		const heard = moving && this.on && !document.hidden;
		const ahead = this.#player?.follow(second, heard) ?? 0;
		if (this.#player?.deaf && this.#context) ear.lost(this.#context);
		if (heard) this.mute = this.some && !this.#player?.playing && !this.#fetching.busy;
		return ahead;
	}
	/** How it went, for the report of the run. */
	went(): Trace['sound'] {
		if (!this.some) return undefined;
		const { state = 'none', starts = 0, peak = 0, deaf = false } = this.#player ?? {};
		const all = new Set(this.#cues.map((c) => c.sound));
		const here = [...all].filter((h) => kept.has(h)).length;
		return { state, on: this.on, all: all.size, here, starts, peak, deaf };
	}

	constructor(clock: Clock, film: () => Shown) {
		this.#clock = clock;
		const touched = () => void this.#wake(true);
		$effect(() => {
			clock.sound = this;
			// Coming back needs no touch where there was one before.
			const seen = () => (document.hidden ? this.#player?.stop() : void this.#wake(false));
			for (const touch of TOUCHES) document.addEventListener(touch, touched);
			document.addEventListener('visibilitychange', seen);
			return () => {
				clock.sound = null;
				for (const touch of TOUCHES) document.removeEventListener(touch, touched);
				document.removeEventListener('visibilitychange', seen);
				this.#player?.stop();
				clock.wait(this, false);
			};
		});
		const key = $derived(film().key);
		$effect(() => {
			if (key === undefined) return;
			void untrack(() => this.#take(key, film));
		});
	}

	/** Any touch opens the page's sound, even before a film with sounds is there. The film stands
	 * for the moment that takes. Playing on after a stand always opens a new one: what stood may be
	 * silent. */
	async #wake(hand: boolean) {
		const { context } = ear;
		const same = this.#player && context === this.#context;
		if (same && context.state === 'running' && this.#player?.playing) return true;
		if (hand && this.on && same && this.#player?.starts && !this.#player.playing) ear.fresh();
		const holds = this.some && !this.#fetching.busy;
		if (holds) this.#clock.wait(this, true);
		const awake = await ear.wake();
		if (awake || (hand && ear.context !== this.#context)) this.#tune();
		if (holds && !this.#fetching.busy) this.#clock.wait(this, false);
		return awake;
	}
	/** The player on the page's sound of now, with the cues of now. */
	#tune() {
		if (!this.#player || this.#context !== ear.context) {
			this.#player?.stop();
			this.#context = ear.context;
			this.#player = new Player(ear.context);
		}
		this.#player.has(this.#cues, kept);
	}

	async #take(key: string, film: () => Shown) {
		this.#cues = film().cues;
		this.some = this.#cues.length > 0;
		if (!this.some) {
			this.#player?.has([], kept);
			return this.#clock.wait(this, false);
		}
		this.#clock.wait(this, true);
		const late = setTimeout(() => this.#clock.wait(this, false), PATIENCE);
		const [, awake] = await Promise.all([
			this.#fetching.run([...new Set(this.#cues.map((c) => c.sound))]),
			ear.wake()
		]);
		clearTimeout(late);
		if (film().key !== key) return;
		this.#tune();
		// No hand has touched the page yet: the film stands at its beginning, and Play is the touch.
		if (!awake && this.on) this.#clock.playing = false;
		this.#clock.wait(this, false);
	}
}
