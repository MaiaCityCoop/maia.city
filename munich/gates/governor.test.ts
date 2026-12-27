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
