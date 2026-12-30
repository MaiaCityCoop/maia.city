// Full HD stays full HD: a GPU that is too slow leaves passes out, never pixels below that.
import { expect, test } from 'bun:test';
import { ALL, Pace, pixels } from '../src/lib/engine/pace';

function slow(pace: Pace, pictures = 2000) {
	for (let i = 0; i < pictures; i++) {
		pace.tell('picture', 200);
		pace.tell('gpu', 200);
	}
	return pace;
}
const FULL = [1920, 1080] as const;

test('however slow a device is, a film on a large screen is drawn in 1920 by 1080', () => {
	const { fine, level } = slow(new Pace());
	expect(level).toBe(0);
	expect(pixels([1440, 810], 2, FULL, fine)).toEqual([1920, 1080]);
	expect(pixels([1920, 1080], 1, FULL, fine)).toEqual([1920, 1080]);
});

test('a film that is saved has every pass and every pixel, however slow the device was', () => {
	const { fine, level } = slow(Pace.whole());
	expect([level, fine]).toEqual([ALL, true]);
});
