// A film as a video that a phone can fill its screen with: the world, the clip over it and the
// words are mixed on a canvas while it does, and the canvas is what the video shows. The sound goes on
// beside it, with the same clock as on the page.
import type { Clock } from './clock.svelte';
import { shareOf, type VideoClip } from './clips';
import { byVideo, compose, enters, linked, type Native } from './native';
import type { Size } from './pace';
import type { Said } from './program';
import { inShape, type Shape } from './shape';
import { write } from './written';

/** Sharp on a phone held sideways, and no more work than the page's own whole screen was there. */
const SIZE = [1536, 864] as const;
/** Milliseconds after which a video that shows nothing never will: the page fills the screen then. */
const PATIENCE = 10_000;

function layer(size: Size) {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = size;
	const pen = canvas.getContext('2d');
	if (!pen) throw new Error('No room for a picture of the film');
	return { canvas, pen };
}
type Layer = ReturnType<typeof layer>;
type Kit = { size: Size; video: HTMLVideoElement; mix: Layer; world: Layer; words: Layer };

export class Filling {
	on = $state(false);
	/** The video has shown nothing yet, and without a picture it cannot fill the screen. */
	#waits = $state(false);
	/** Whether this device needs it; everywhere else nothing of this is ever made. */
	readonly can = byVideo({
		node: document.documentElement,
		video: HTMLVideoElement.prototype,
		canvas: HTMLCanvasElement.prototype
	});
	#clock: Clock;
	#shape: () => Shape | undefined;
	#kit: Kit | null = null;
	#ink: HTMLCanvasElement | null = null;
	#over: { clip: VideoClip; video: HTMLVideoElement } | null = null;
	#says: Said[] = [];

	constructor(clock: Clock, shape: () => Shape | undefined) {
		[this.#clock, this.#shape] = [clock, shape];
		$effect(() => {
			if (!this.on && !this.#waits) return;
			const next = () => {
				this.#mix();
				frame = requestAnimationFrame(next);
			};
			let frame = requestAnimationFrame(next);
			return () => cancelAnimationFrame(frame);
		});
		// What stops the film stops its video, so that the button on it says what is true.
		$effect(() => {
			const { on, playing } = { on: this.on, playing: clock.playing };
			const video = this.#kit?.video;
			if (!on || !video || video.paused !== playing) return;
			if (playing) this.#play(video);
			else video.pause();
		});
	}
	/** So many pixels the world is drawn in while this shows it. */
	get size(): Size | null {
		return this.on ? (this.#kit?.size ?? null) : null;
	}

	/** The video that will fill the screen. */
	readonly holds = (video: HTMLVideoElement) => {
		const size = inShape(SIZE, this.#shape());
		const kit = { size, video, mix: layer(size), world: layer(size), words: layer(size) };
		this.#kit = kit;
		const stream = kit.mix.canvas.captureStream();
		video.srcObject = stream;
		const stop = linked(video, this.#clock, (on) => (this.on = on));
		const ready = () => (this.#waits = false);
		video.addEventListener('loadedmetadata', ready);
		const late = setTimeout(ready, PATIENCE);
		this.#waits = true;
		this.#play(video);
		this.#words();
		return () => {
			stop();
			clearTimeout(late);
			video.removeEventListener('loadedmetadata', ready);
			ready();
			[this.#kit, this.on] = [null, false];
			for (const track of stream.getTracks()) track.stop();
			video.srcObject = null;
			// The browser frees canvases late unless it is told.
			for (const { canvas } of [kit.mix, kit.world, kit.words]) canvas.width = 0;
		};
	};
	#play(video: HTMLVideoElement) {
		// Refused without a touch: the next one is the button that fills the screen, which asks again.
		void video.play().catch(() => undefined);
	}

	/** Fills the screen; false where the page has to do it. Only in the course of a touch. */
	enter(): boolean {
		const video = this.#kit?.video;
		if (!video) return false;
		this.#play(video);
		return enters(video as Native);
	}

	/** The world's picture, while it is still on its canvas: the browser takes it away after. */
	drawn(canvas: HTMLCanvasElement) {
		if (!this.on && !this.#waits) return;
		const kit = this.#kit;
		kit?.world.pen.drawImage(canvas, 0, 0, ...kit.size);
	}
	/** Which clip hides the world, if one does. */
	covered(clip: VideoClip | undefined, video: HTMLVideoElement | undefined) {
		this.#over = clip && video ? { clip, video } : null;
	}
	/** What the film's draw programs put over the world. */
	inked(canvas: HTMLCanvasElement | null) {
		this.#ink = canvas;
		this.#words();
	}
	said(says: Said[]) {
		this.#says = says;
		this.#words();
	}
	/** Letters and their shadows cost the most: they are written only when they change. */
	#words() {
		if (!this.#kit) return;
		const { size, words } = this.#kit;
		const { pen } = words;
		pen.clearRect(0, 0, ...size);
		if (this.#ink) pen.drawImage(this.#ink, 0, 0, ...size);
		const { fontFamily } = getComputedStyle(document.body);
		for (const s of this.#says) write(pen, s, size, fontFamily);
	}
	#mix() {
		const kit = this.#kit;
		if (!kit) return;
		const { clip, video } = this.#over ?? {};
		const share = clip ? shareOf(clip, this.#clock.second) : 0;
		compose<CanvasImageSource>(kit.mix.pen, kit.size, {
			world: kit.world.canvas,
			clip:
				video?.videoWidth && share
					? { from: video, share, size: [video.videoWidth, video.videoHeight] }
					: null,
			words: this.#ink || this.#says.length ? kit.words.canvas : null
		});
	}
}
