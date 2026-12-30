// Whether a view fills the whole screen, and whether its controls are out of the way.
import type { Clock } from './clock.svelte';
import { fills, hides, REST } from './whole';

export class Whole {
	on = $state(false);
	/** Nobody has touched it for a while: only the picture is left. */
	quiet = $state(false);
	#touched = $state(0);
	#node: HTMLElement | undefined;
	#clock: Clock;
	#native: { enter(): boolean } | undefined;

	/** `native`: what fills the screen where the page cannot, if it can now. */
	constructor(clock: Clock, native?: { enter(): boolean }) {
		[this.#clock, this.#native] = [clock, native];
		$effect(() => {
			const [on, playing, since] = [this.on, clock.playing, this.#touched];
			this.quiet = false;
			const later = setTimeout(() => {
				this.quiet = hides({ on, playing, still: performance.now() - since });
			}, REST + 50);
			return () => clearTimeout(later);
		});
		$effect(() => {
			if (!this.on) return;
			const page = document.documentElement;
			const before = page.style.overflow;
			page.style.overflow = 'hidden';
			return () => {
				page.style.overflow = before;
			};
		});
	}

	/** The element that fills the screen; it hears what is done to it. */
	readonly holds = (node: HTMLElement) => {
		this.#node = node;
		const touch = () => this.touch();
		const key = (e: KeyboardEvent) => (e.key === 'Escape' && this.on ? this.leave() : touch());
		const changed = () => {
			if (!document.fullscreenElement) this.on = false;
		};
		node.addEventListener('pointermove', touch);
		node.addEventListener('pointerdown', touch);
		document.addEventListener('keydown', key);
		document.addEventListener('fullscreenchange', changed);
		return () => {
			node.removeEventListener('pointermove', touch);
			node.removeEventListener('pointerdown', touch);
			document.removeEventListener('keydown', key);
			document.removeEventListener('fullscreenchange', changed);
		};
	};
	touch() {
		this.#touched = performance.now();
	}
	/** Fills the screen and plays. */
	play() {
		this.#clock.playing = true;
		if (this.#native?.enter()) return;
		this.on = true;
		this.touch();
		if (this.#node) void fills(this.#node);
	}
	leave() {
		this.on = false;
		if (document.fullscreenElement) void document.exitFullscreen();
	}
}
