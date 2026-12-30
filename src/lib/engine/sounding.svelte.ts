// The sound of the film in view: streamed in the order it is needed, mixed here into one track, and
// played with the film's clock. All of it is there before the film goes; where the sounds are slow to
// arrive only the beginning is, and the rest joins it. A film without sounds opens nothing.
import { untrack } from 'svelte';
import type { Trace } from '../../../api/shared';
import { action } from '../data.svelte';
import type { Clock } from './clock.svelte';
import { gathered } from './heard';
import { head, mixed } from './mix';
import { type Cue, Player, reaches } from './sound';

const TOUCHES = ['pointerup', 'click', 'keydown'] as const;
/** Milliseconds a film waits for its first sounds; then it begins, and they join it. */
const PATIENCE = 12_000;

/** `key` changes when the film does. */
type Shown = { key: string | undefined; cues: Cue[]; seconds: number };

/** The page's: a touch in one film counts for the next. */
let page: { player: Player; silence: string } | undefined;
function opened() {
	page ??= {
		player: new Player(() => new Audio()),
		silence: URL.createObjectURL(new Blob([head(400), new Uint8Array(400)], { type: 'audio/wav' }))
	};
	return page;
}

export class Sounding {
	on = $state(true);
	/** Whether there is anything to hear. */
	some = $state(false);
	/** What should sound now has not arrived yet. */
	late = $state(false);
	#clock: Clock;
	#cues: Cue[] = [];
	#here = new Map<string, AudioBuffer>();
	#arrived = 0;
	#peak = 0;
	#urls: string[] = [];
	#gone = false;

	readonly #fetching = action((hashes: string[]) => gathered(hashes, this.#here));
	readonly error = $derived(this.#fetching.error);

	get playing() {
		return this.some && (page?.player.playing ?? false);
	}
	get begins() {
		return this.some && (page?.player.begins ?? false);
	}
	follow(second: number, moving: boolean, went = false) {
		if (!this.some) return 0;
		const { player } = opened();
		const heard = moving && this.on && !document.hidden;
		const ahead = player.follow(second, heard, went);
		if (heard) {
			this.late = !player.has(second) && this.#fetching.busy;
			// A film never runs on in silence. A browser that wants a touch first gets it with Play, and
			// what pauses the sound, as a key for media does, pauses the film.
			if (player.halted || player.blocked) this.#clock.playing = false;
		}
		return ahead;
	}
	/** How it went, for the report of the run. */
	went(): Trace['sound'] {
		if (!this.some) return undefined;
		const { player } = opened();
		const state = player.blocked ? 'blocked' : player.playing ? 'playing' : 'stands';
		const all = new Set(this.#cues.map((c) => c.sound)).size;
		const { starts, deaf, jumps } = player;
		const held = Math.round(this.#clock.stood * 100) / 100;
		return {
			state,
			on: this.on,
			all,
			here: this.#arrived,
			starts,
			peak: this.#peak,
			deaf,
			held,
			jumps
		};
	}

	constructor(clock: Clock, film: () => Shown) {
		this.#clock = clock;
		const touched = () => {
			const { player, silence } = opened();
			player.touched(silence);
		};
		$effect(() => {
			clock.sound = this;
			const hidden = () => document.hidden && page?.player.stop();
			for (const touch of TOUCHES) document.addEventListener(touch, touched);
			document.addEventListener('visibilitychange', hidden);
			return () => {
				this.#gone = true;
				clock.sound = null;
				for (const touch of TOUCHES) document.removeEventListener(touch, touched);
				document.removeEventListener('visibilitychange', hidden);
				this.#empty();
				clock.wait(this, false);
			};
		});
		const key = $derived(film().key);
		$effect(() => {
			if (key === undefined) return;
			void untrack(() => this.#take(key, film));
		});
	}

	#empty() {
		page?.player.empty();
		for (const url of this.#urls) URL.revokeObjectURL(url);
		this.#urls = [];
	}

	async #take(key: string, film: () => Shown) {
		const { cues, seconds } = film();
		const old = () => this.#gone || film().key !== key;
		this.#empty();
		this.#cues = [...cues].sort((a, b) => a.at - b.at);
		this.some = cues.length > 0;
		this.#arrived = 0;
		if (!this.some) return this.#clock.wait(this, false);
		this.#clock.wait(this, true);
		const late = setTimeout(() => this.#clock.wait(this, false), PATIENCE);
		try {
			const until = (reach: number) => this.#cues.filter((c) => c.at < reach);
			const began = performance.now();
			// Asked as if they were slow, to see whether they are.
			const [first] = reaches(seconds, Number.POSITIVE_INFINITY);
			await this.#fetching.run(until(first).map((c) => c.sound));
			for (const reach of reaches(seconds, performance.now() - began)) {
				if (old()) return;
				const now = until(reach);
				await this.#fetching.run(now.map((c) => c.sound));
				if (old()) return;
				this.#arrived = this.#here.size;
				const { file, peak } = await mixed(now, reach, this.#here);
				if (old()) return;
				this.#peak = Math.max(this.#peak, peak);
				const url = URL.createObjectURL(file);
				this.#urls.push(url);
				opened().player.take(url, reach);
				this.#clock.wait(this, false);
			}
		} finally {
			clearTimeout(late);
			if (!old()) {
				this.#here = new Map();
				this.#clock.wait(this, false);
			}
		}
	}
}
