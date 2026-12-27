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
	expect(g.ratio).toBeLessThan(1);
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
