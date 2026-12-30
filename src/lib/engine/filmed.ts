// The videos of a film's clips on this device, and one of them picture by picture for a file.
import { inClip, type VideoClip } from './clips';
import { bytes } from './heard';

/** A video whole, under an address of this page's own; whoever asks gives it back (revokeObjectURL). */
export async function videoUrl(hash: string): Promise<string> {
	return URL.createObjectURL(new Blob([await bytes(hash)], { type: 'video/mp4' }));
}

/** Waits for one of an element's events, and throws if it breaks instead. */
function once(video: HTMLVideoElement, what: string, then: () => void): Promise<void> {
	return new Promise((done, fail) => {
		const { signal, abort } = stopping();
		const good = () => {
			abort();
			done();
		};
		const bad = () => {
			abort();
			fail(new Error(`A video cannot be shown: ${video.error?.message || 'unknown form'}`));
		};
		video.addEventListener(what, good, { signal });
		video.addEventListener('error', bad, { signal });
		then();
	});
}
function stopping() {
	const all = new AbortController();
	return { signal: all.signal, abort: () => all.abort() };
}

/** The pictures of a film's clips, each at just its second, however long it takes. */
export class Filmed {
	#all = new Map<string, { url: string; video: HTMLVideoElement }>();

	async #open(hash: string): Promise<HTMLVideoElement> {
		const known = this.#all.get(hash);
		if (known) return known.video;
		const video = document.createElement('video');
		[video.muted, video.playsInline, video.preload] = [true, true, 'auto'];
		const url = await videoUrl(hash);
		this.#all.set(hash, { url, video });
		await once(video, 'loadeddata', () => (video.src = url));
		return video;
	}
	async at(clip: VideoClip, second: number): Promise<ImageBitmap> {
		const video = await this.#open(clip.video);
		// A little into the picture, so that rounding never shows the one before.
		const to = Math.min(inClip(clip, second) + 0.002, video.duration - 0.02);
		if (Math.abs(video.currentTime - to) > 1e-4)
			await once(video, 'seeked', () => (video.currentTime = to));
		return createImageBitmap(video);
	}
	close() {
		for (const { url, video } of this.#all.values()) {
			video.removeAttribute('src');
			video.load();
			URL.revokeObjectURL(url);
		}
		this.#all.clear();
	}
}
