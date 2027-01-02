// A film over the whole screen: the browser's own fullscreen where there is one, the whole page
// where there is none (an iPhone gives it to videos only), and controls that leave the picture alone.
import { expect, test } from 'bun:test';
import { bars, fills, hides } from '../src/lib/engine/whole';

test('it asks for the real screen, and goes on without it', async () => {
	let asked = 0;
	const gives = { requestFullscreen: async () => void asked++ };
	const refuses = { requestFullscreen: () => Promise.reject(new TypeError('not allowed')) };
	expect([await fills(gives), await fills(refuses), await fills({})]).toEqual([true, false, false]);
	expect(asked).toBe(1);
});

test('the controls go only while the whole screen plays and nobody touches it', () => {
	expect(hides({ on: true, playing: true, still: 3000 })).toBe(true);
	expect(hides({ on: true, playing: true, still: 500 })).toBe(false);
	expect(hides({ on: true, playing: false, still: 3000 })).toBe(false);
	expect(hides({ on: false, playing: true, still: 3000 })).toBe(false);
});

test('only an iPhone in Safari is told of the Home Screen', () => {
	const gives = { requestFullscreen: async () => {} };
	expect(bars({}, { standalone: false })).toBe(true);
	expect(bars({}, { standalone: true })).toBe(false);
	expect(bars(gives, { standalone: false })).toBe(false);
	expect(bars(gives, {})).toBe(false);
});
