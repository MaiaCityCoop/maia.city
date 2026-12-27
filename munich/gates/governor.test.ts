// The governor must reach 60 fps on a card too slow for full resolution, and settle there.
import { expect, test } from 'bun:test';
import { Governor } from '../engine/governor';

/** A card whose frame time grows with the pixels it draws; the screen shows 60 at most. */
const card = (msAtFull: number) => (ratio: number) =>
	Math.max(1000 / 60, 2 + msAtFull * ratio ** 2);

test('a card at half the speed it needs ends up at 60 and stays there', () => {
	const time = card(32);
	const g = new Governor(1);
	const last: number[] = [];
	for (let i = 0; i < 60 * 120; i++) {
		g.frame(time(g.ratio));
		if (i > 60 * 60) last.push(time(g.ratio));
	}
	expect(last.filter((ms) => ms > 1000 / 55).length / last.length).toBeLessThan(0.05);
	expect(g.ratio).toBeGreaterThan(0.55);
});

test('a fast card keeps full resolution, and a hidden tab changes nothing', () => {
	const g = new Governor(1);
	for (let i = 0; i < 600; i++)
		if (i % 100 === 0) g.pause();
		else g.frame(card(6)(g.ratio));
	expect(g.ratio).toBe(1);
});

test('it never claims a frame rate it has not measured', () => {
	const g = new Governor(1);
	expect(g.fps).toBeNull();
	for (let i = 0; i < 12; i++) g.frame(900);
	expect(g.fps).toBeLessThan(1.3);
	// It gives up what it can, but not sharpness: these frames are as late with fewer pixels.
	expect([g.mirrors, g.ratio]).toEqual([false, 1]);
});

/** The same card, where a cheaper way of drawing saves time as well. */
const saving = (msAtFull: number) => (g: Governor) =>
	card(msAtFull * { high: 1, medium: 0.6, low: 0.3 }[g.quality])(g.ratio);

test('a card that needs more than sharpness gets a cheaper way of drawing, and stays sharp', () => {
	const g = new Governor(1);
	for (let i = 0; i < 60 * 120; i++) g.frame(saving(60)(g));
	expect(g.quality).not.toBe('high');
	expect(g.ratio).toBeGreaterThan(0.6);
	expect(saving(60)(g)).toBeLessThan(1000 / 55);
});

test('a phone starts cheap and works its way up only as far as it is told', () => {
	const g = new Governor(1, { from: 'low', best: 'medium' });
	expect(g.quality).toBe('low');
	for (let i = 0; i < 60 * 60; i++) g.frame(saving(5)(g));
	expect(g.quality).toBe('medium');
});

test('a phone begins with few pixels and gets a sharper picture once it has shown that it can', () => {
	const g = Governor.as('auto', 3, true);
	expect(g.ratio).toBe(1);
	for (let i = 0; i < 60 * 90; i++) g.frame(saving(2)(g));
	expect(g.ratio).toBe(1.5);
	// However many pixels a screen has, a phone is never asked for all of them.
	for (let i = 0; i < 60 * 600; i++) g.frame(16);
	expect(g.ratio).toBe(1.5);
	const slow = Governor.as('auto', 3, true);
	for (let i = 0; i < 60 * 90; i++) slow.frame(card(40)(slow.ratio));
	expect([slow.quality, slow.ratio < 1]).toEqual(['low', true]);
	// A screen with one pixel to each of the page's has no sharper picture to give.
	expect(Governor.as('auto', 1, true).ratio).toBe(1);
});

/** An iPad: two pixels to each of the page's, and nearly a million of those. */
const tablet = () => Governor.as('auto', 2, true, 1180 * 820);
/** Runs `seconds` on a machine whose frames take `ms`, and says how sharp each of them was. */
function ran(g: Governor, seconds: number, ms: (g: Governor) => number): number[] {
	const sharp: number[] = [];
	for (let t = 0; t < seconds * 1000; ) {
		const took = ms(g);
		t += took;
		g.frame(took);
		sharp.push(g.ratio);
	}
	return sharp;
}

test('a picture is not made coarse where that saves no time', () => {
	// A battery that saves power shows thirty frames, however few pixels they have; and a processor
	// that is late with the city's people is as late in a small picture.
	for (const slow of [() => 1000 / 30, (g: Governor) => 36 + 2 * g.ratio ** 2]) {
		const g = tablet();
		const sharp = ran(g, 120, slow);
		expect(g.ratio).toBeGreaterThanOrEqual(1);
		expect(sharp.filter((r) => r < 1).length / sharp.length).toBeLessThan(0.1);
	}
	// On a computer it is the way of drawing that gives in then, and the picture stays sharp.
	const g = new Governor(1);
	ran(g, 60, (now) => ({ high: 40, medium: 24, low: 14 })[now.quality]);
	expect([g.quality, g.ratio]).toEqual(['low', 1]);
});

test('a phone or a tablet gives up only a little sharpness, and none for a frame or two', () => {
	const slow = tablet();
	ran(slow, 90, (g) => card(60)(g.ratio));
	expect(slow.ratio).toBeCloseTo(0.8);
	const nearly = tablet();
	ran(nearly, 90, () => 1000 / 50);
	expect(nearly.ratio).toBe(1);
	// A computer still goes for the sixty.
	const computer = new Governor(1);
	ran(computer, 90, (g) => card(19)(g.ratio));
	expect(computer.ratio).toBeLessThan(1);
});

test('while the city grows nothing is measured: late frames say what is built, not what is drawn', () => {
	const g = tablet();
	for (let i = 0; i < 600; i++) expect(g.frame(300, true)).toBe(false);
	expect([g.ratio, g.fps]).toEqual([1, null]);
	// Once it stands, a tablet that can is as sharp as it may be before half a minute is over.
	ran(g, 30, () => 1000 / 60);
	expect(g.ratio).toBeCloseTo(Math.sqrt(1.3e6 / (1180 * 820)));
});

test('the frames in which a sharper picture gets its room do not count against it', () => {
	const g = Governor.as('auto', 3, true, 393 * 852);
	let [was, since] = [g.ratio, 0];
	ran(g, 60, () => {
		if (g.ratio !== was) [was, since] = [g.ratio, 0];
		return since++ < 3 && g.ratio !== 1 ? 250 : 1000 / 60;
	});
	expect(g.ratio).toBe(1.5);
});

test('a tablet or a phone with a small city is as sharp as any, though its picture is called lite', () => {
	// What makes that city light is how much of it is built. A tablet that had once closed on the whole
	// one never got more than one in seven of its pixels.
	for (const [pixels, points, most] of [
		[2, 1180 * 820, Math.sqrt(1.3e6 / (1180 * 820))],
		[3, 393 * 852, 1.5]
	] as const) {
		const g = Governor.as('lite', pixels, true, points);
		expect(g.ratio).toBe(1);
		ran(g, 60, () => 1000 / 60);
		expect([g.quality, g.ratio]).toEqual(['low', most]);
	}
	// With a mouse one asks for few pixels, and gets few.
	expect(Governor.as('lite', 2, false).ratio).toBe(0.75);
});
