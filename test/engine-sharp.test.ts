// Full HD stays full HD: a GPU that is too slow leaves passes out, never pixels below that.
import { expect, test } from 'bun:test';
import { ALL, Pace, sized } from '../src/lib/engine/pace';

function slow(pace: Pace, pictures = 2000) {
	for (let i = 0; i < pictures; i++) {
		pace.tell('picture', 200);
		pace.tell('gpu', 200);
	}
	return pace;
}
const canvas = (width: number, height: number) =>
	({ width: 0, height: 0, getBoundingClientRect: () => ({ width, height }) }) as HTMLCanvasElement;
const FULL = [1920, 1080] as const;

test('however slow a device is, a film on a large screen is drawn in 1920 by 1080', () => {
	const pace = slow(new Pace());
	expect(pace.level).toBe(0);
	Object.assign(globalThis, { devicePixelRatio: 2 });
	expect(sized(canvas(1440, 810), { exact: null, pace }, FULL)).toEqual([1920, 1080]);
	// In full screen on a phone it is the film's own size, whatever the screen has.
	const phone = canvas(844, 390);
	expect(sized(phone, { exact: FULL, pace }, FULL)).toEqual([1920, 1080]);
	expect([phone.width, phone.height]).toEqual([1920, 1080]);
});

test('a film that is saved has every pass and every pixel, however slow the device was', () => {
	const { fine, level } = slow(Pace.whole());
	expect([level, fine]).toEqual([ALL, true]);
});
