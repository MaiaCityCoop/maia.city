// A hand on the picture of a film: a click plays and pauses, a drag or a sideways scroll moves it.
import { expect, test } from 'bun:test';
import { hand } from '../src/lib/engine/hand';

function picture(playing = true) {
	const clock = {
		...{ second: 20, playing, length: 100 },
		go(to: number) {
			clock.second = Math.min(Math.max(to, 0), clock.length);
		}
	};
	const node = Object.assign(new EventTarget(), { clientWidth: 600, setPointerCapture() {} });
	const off = hand(clock)(node as never);
	const tell = (type: string, more: object = {}) => {
		const e = Object.assign(new Event(type, { cancelable: true }), {
			button: 0,
			buttons: 1,
			...more
		});
		node.dispatchEvent(e);
		return e;
	};
	return { clock, tell, off };
}

test('a click plays and pauses', () => {
	const { clock, tell, off } = picture();
	const click = () => {
		tell('pointerdown', { clientX: 10 });
		tell('pointermove', { clientX: 12 });
		tell('pointerup', { clientX: 12 });
		tell('click');
	};
	click();
	expect([clock.playing, clock.second]).toEqual([false, 20]);
	click();
	expect(clock.playing).toBe(true);
	off();
	click();
	expect(clock.playing).toBe(true);
});

test('a drag moves the film, which stands meanwhile and then goes on as it did', () => {
	for (const playing of [true, false]) {
		const { clock, tell } = picture(playing);
		tell('pointerdown', { clientX: 100 });
		tell('pointermove', { clientX: 200 });
		expect([clock.playing, clock.second]).toEqual([false, 30]);
		tell('pointermove', { clientX: 40 });
		expect(clock.second).toBe(14);
		tell('pointerup', { clientX: 40 });
		tell('click');
		expect(clock.playing).toBe(playing);
	}
});

test('a sideways scroll moves it too, and scrolling the page stays what it is', async () => {
	const { clock, tell } = picture();
	expect(tell('wheel', { deltaX: 0, deltaY: 50 }).defaultPrevented).toBe(false);
	expect([clock.playing, clock.second]).toEqual([true, 20]);
	expect(tell('wheel', { deltaX: 60, deltaY: 3 }).defaultPrevented).toBe(true);
	expect([clock.playing, clock.second]).toEqual([false, 26]);
	await new Promise((done) => setTimeout(done, 350));
	expect(clock.playing).toBe(true);
});
