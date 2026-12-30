// The whole screen of a device that gives it to a video only, as an iPhone does: the film is mixed
// into one picture, and that picture is made a video (native.svelte.ts). Here is what needs no page.
import type { Size } from './pace';

/** What iPhones have, and no list of types knows. */
export type Native = { webkitSupportsFullscreen?: boolean; webkitEnterFullscreen?: () => void };

export const byVideo = ({ node, video, canvas }: Record<'node' | 'video' | 'canvas', object>) =>
	!('requestFullscreen' in node) && 'webkitEnterFullscreen' in video && 'captureStream' in canvas;

/** Fills the screen with it, and says whether that went. Has to be called while a finger's touch is
 * dealt with, for a video that has shown a picture already. */
export function enters(video: Native): boolean {
	if (!video.webkitSupportsFullscreen || !video.webkitEnterFullscreen) return false;
	try {
		video.webkitEnterFullscreen();
		return true;
	} catch {
		return false; // It will not now: the page fills the screen itself, as it always could.
	}
}

/** The piece of a picture that fills another shape: x, y, width, height. */
export function cropped([w, h]: Size, [wide, high]: Size): [number, number, number, number] {
	const fits = Math.min(w / wide, h / high);
	const [cw, ch] = [wide * fits, high * fits];
	return [(w - cw) / 2, (h - ch) / 2, cw, ch];
}

type Pen<T> = {
	globalAlpha: number;
	drawImage(from: T, ...at: [number, number, number, number]): void;
	drawImage(from: T, ...at: [number, number, number, number, number, number, number, number]): void;
};
export type Layers<T> = {
	world: T;
	/** What lies over the world, how much of it is seen, and its own size. */
	clip: { from: T; share: number; size: Size } | null;
	words: T | null;
};
/** One picture of the film from what the page lays over each other. */
export function compose<T>(pen: Pen<T>, size: Size, { world, clip, words }: Layers<T>) {
	const [w, h] = size;
	if (!clip || clip.share < 1) pen.drawImage(world, 0, 0, w, h);
	if (clip) {
		pen.globalAlpha = clip.share;
		pen.drawImage(clip.from, ...cropped(clip.size, size), 0, 0, w, h);
		pen.globalAlpha = 1;
	}
	if (words) pen.drawImage(words, 0, 0, w, h);
}

/** While it fills the screen the only buttons are its own: they move the film's clock. */
export function linked(
	video: EventTarget,
	clock: { playing: boolean },
	fills: (on: boolean) => void
): () => void {
	let on = false;
	const is = (now: boolean) => () => {
		on = now;
		fills(now);
	};
	const plays = (now: boolean) => () => {
		if (on) clock.playing = now;
	};
	const all = {
		webkitbeginfullscreen: is(true),
		webkitendfullscreen: is(false),
		play: plays(true),
		pause: plays(false)
	};
	for (const [what, then] of Object.entries(all)) video.addEventListener(what, then);
	return () => {
		for (const [what, then] of Object.entries(all)) video.removeEventListener(what, then);
	};
}
