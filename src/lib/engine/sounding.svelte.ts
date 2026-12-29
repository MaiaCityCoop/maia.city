// The sound of the film in view: fetched once, played with its clock, and on or off for whoever
// watches. A film without sounds opens nothing.
import { untrack } from 'svelte';
import { blobUrl } from '../blobs';
import { action } from '../data.svelte';
import type { Clock } from './clock.svelte';
import type { FilmData } from './film';
import { cuesOf, Player } from './sound';

/** A browser plays nothing before a hand has touched the page, and an iPhone stops again when
 * something else sounds: every touch asks for it once more. */
const TOUCHES = ['pointerup', 'keydown'] as const;

/** On an iPhone a film sounds as films do, also when the switch at its side is on silent. */
function asFilm() {
	const { audioSession } = navigator as { audioSession?: { type: string } };
	if (audioSession) audioSession.type = 'playback';
}

/** `key` changes when the film does. */
type Shown = { key: string | undefined; film: FilmData | null };

export class Sounding {
	on = $state(true);
	/** Whether there is anything to hear. */
	some = $state(false);
	#context: AudioContext | undefined;
	#player: Player | undefined;
	#kept = new Map<string, AudioBuffer>();

	readonly #fetching = action(async (context: AudioContext, hashes: string[]) => {
		await Promise.all(
			hashes.map(async (hash) => {
				if (this.#kept.has(hash)) return;
				const res = await fetch(await blobUrl(hash));
				if (!res.ok) throw new Error(`A sound did not arrive (${res.status})`);
				this.#kept.set(hash, await context.decodeAudioData(await res.arrayBuffer()));
			})
		);
		return true;
	});
	readonly error = $derived(this.#fetching.error);

	get playing() {
		return this.#player?.playing ?? false;
	}
	follow(second: number, moving: boolean) {
		return this.#player?.follow(second, moving && this.on && !document.hidden) ?? 0;
	}

	constructor(clock: Clock, film: () => Shown) {
		const wake = () => {
			if (this.#context && this.#context.state !== 'running') void this.#context.resume();
		};
		$effect(() => {
			clock.sound = this;
			const hidden = () => document.hidden && this.#player?.stop();
			for (const touch of TOUCHES) document.addEventListener(touch, wake);
			document.addEventListener('visibilitychange', hidden);
			return () => {
				clock.sound = null;
				for (const touch of TOUCHES) document.removeEventListener(touch, wake);
				document.removeEventListener('visibilitychange', hidden);
				void this.#context?.close();
			};
		});
		const key = $derived(film().key);
		$effect(() => {
			if (key === undefined) return;
			void untrack(() => this.#take(key, film));
		});
	}

	async #take(key: string, film: () => Shown) {
		const { film: shown } = film();
		if (!shown) return;
		const cues = cuesOf(shown);
		this.some = cues.length > 0;
		if (!this.some) return this.#player?.has([], this.#kept);
		if (!this.#context) {
			asFilm();
			this.#context = new AudioContext();
			this.#player = new Player(this.#context);
		}
		await this.#fetching.run(this.#context, [...new Set(cues.map((c) => c.sound))]);
		if (film().key === key) this.#player?.has(cues, this.#kept);
	}
}
