// A scene that is far too much for a GPU: fewer pixels at once, and all of them again once it is over.
import { expect, test } from 'bun:test';
import { ALL, Pace, pixels, shrunk } from '../src/lib/engine/pace';

/** A GPU that takes as long as it has pixels to draw: `whole` ms for all of them. */
function plays(pace: Pace, whole: number, pictures: number) {
	const seen: number[] = [];
	for (let i = 0; i < pictures; i++) {
		const gpu = 2 + (whole - 2) * pace.share ** 2;
		pace.tell('picture', Math.max(gpu, 16.7));
		pace.tell('gpu', gpu);
		seen.push(gpu);
	}
	return seen;
}

test('a scene of 45 ms a picture is on time after a few pictures', () => {
	const pace = new Pace({ read: () => '0', write: () => {} });
	expect(pace.share).toBe(1);
	expect(
		plays(pace, 45, 60)
			.slice(12)
			.every((ms) => ms < 16)
	).toBe(true);
	expect(pace.share).toBeLessThan(0.65);
});

test('a scene that gets heavy leaves out all passes first, at once', () => {
	const pace = new Pace();
	expect([pace.level, pace.share]).toEqual([ALL, 1]);
	plays(pace, 200, 14);
	expect(pace.level).toBe(0);
	expect(pace.share).toBe(0.4);
});

test('every pixel comes back when the scene is light again, and it does not swing in between', () => {
	const pace = new Pace({ read: () => '0', write: () => {} });
	plays(pace, 45, 30);
	const low = pace.share;
	const shares = new Set<number>();
	for (let i = 0; i < 300; i++) {
		plays(pace, 45, 1);
		shares.add(pace.share);
	}
	expect([...shares]).toEqual([low]);
	plays(pace, 8, 300);
	expect(pace.share).toBe(1);
});

test('one slow picture, or a GPU that keeps up, costs no pixels', () => {
	const pace = new Pace({ read: () => '0', write: () => {} });
	for (let i = 0; i < 200; i++) plays(pace, i % 9 ? 12 : 60, 1);
	expect(pace.share).toBe(1);
});

test('a picture has its share of the pixels, even both ways', () => {
	expect(pixels([1440, 810], 2, [1920, 1080], false, 0.5)).toEqual([960, 540]);
	expect(pixels([1440, 810], 2, [1920, 1080], false)).toEqual([1920, 1080]);
	const [w, h] = pixels([1441, 811], 2, undefined, true, 0.8);
	expect([w % 2, h % 2]).toEqual([0, 0]);
});

test('a film that fills a phone, always so many pixels, is drawn in fewer too and scaled up', () => {
	expect(shrunk([1920, 1080], 1)).toEqual([1920, 1080]);
	expect(shrunk([1920, 1080], 0.5)).toEqual([960, 540]);
	expect(shrunk([1080, 1920], 0.64)).toEqual([692, 1228]);
});

test('a film that is saved has every pass and every pixel, however slow the device was', () => {
	const pace = Pace.whole();
	plays(pace, 400, 200);
	expect([pace.level, pace.share]).toEqual([ALL, 1]);
});
