// The whole screen of an iPhone, which it gives to a video only: the film, its clips and its words
// become one picture, and that picture a video that keeps to the film's play and pause.
import { expect, test } from 'bun:test';
import { byVideo, compose, cropped, enters, linked } from '../src/lib/engine/native';

test('only a device that gives its screen to nothing but a video gets one', () => {
	const phone = { video: { webkitEnterFullscreen() {} }, canvas: { captureStream() {} } };
	expect(byVideo({ node: {}, ...phone })).toBe(true);
	expect(byVideo({ node: { requestFullscreen() {} }, ...phone })).toBe(false);
	expect(byVideo({ node: {}, ...phone, video: {} })).toBe(false);
	expect(byVideo({ node: {}, ...phone, canvas: {} })).toBe(false);
});

test('a video that has no picture yet, or refuses, leaves the page to fill the screen', () => {
	let asked = 0;
	const video = (webkitSupportsFullscreen: boolean, refuses = false) => ({
		webkitSupportsFullscreen,
		webkitEnterFullscreen() {
			asked++;
			if (refuses) throw new DOMException('no', 'InvalidStateError');
		}
	});
	expect([enters(video(true)), enters(video(false)), enters(video(true, true))]).toEqual([
		...[true, false, false]
	]);
	expect(asked).toBe(2);
});

test('a clip of another shape fills the picture, as it does on the page', () => {
	expect(cropped([1920, 1080], [1536, 864])).toEqual([0, 0, 1920, 1080]);
	expect(cropped([1000, 1000], [1600, 800])).toEqual([0, 250, 1000, 500]);
	expect(cropped([2000, 500], [500, 500])).toEqual([750, 0, 500, 500]);
});

test('the world lies under the clip and the words over both; what a clip hides is not drawn', () => {
	const drawn: [unknown, number][] = [];
	const pen = {
		globalAlpha: 1,
		drawImage(what: unknown) {
			drawn.push([what, this.globalAlpha]);
		}
	};
	const size = [1536, 864] as const;
	const clip = (share: number) => ({ from: 'clip', share, size: [1920, 1080] as const });
	compose(pen, size, { world: 'world', words: 'words', clip: clip(0.25) });
	expect(drawn.splice(0)).toEqual([
		['world', 1],
		['clip', 0.25],
		['words', 1]
	]);
	compose(pen, size, { world: 'world', words: null, clip: clip(1) });
	expect(drawn.splice(0)).toEqual([['clip', 1]]);
	compose(pen, size, { world: 'world', words: null, clip: null });
	expect(drawn).toEqual([['world', 1]]);
});

test('its own play and pause are the film’s, and only while it fills the screen', () => {
	const video = new EventTarget();
	const clock = { playing: true };
	const told: boolean[] = [];
	const stop = linked(video, clock, (on) => told.push(on));
	const does = (what: string) => video.dispatchEvent(new Event(what));
	// It is paused and played behind the page too, to be ready.
	does('pause');
	expect(clock.playing).toBe(true);
	does('webkitbeginfullscreen');
	does('pause');
	expect(clock.playing).toBe(false);
	does('play');
	expect(clock.playing).toBe(true);
	does('webkitendfullscreen');
	does('pause');
	expect([clock.playing, told]).toEqual([true, [true, false]]);
	stop();
	does('webkitbeginfullscreen');
	expect(told).toHaveLength(2);
});
