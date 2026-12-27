// How the game looks from the stands: passes find their man, most of them over a dozen metres and
// more, the ball stays with one side for a while, few tackles, and shots that miss the goal, half
// of them over the bar. Numbers of real games of the first three leagues are the ruler.
import { describe, expect, test } from 'bun:test';
import { END } from '../engine/stadium/match/clock';
import type { Act } from '../engine/stadium/match/play/game';
import { behind, fly, still } from '../engine/stadium/match/play/flight';
import { played } from '../engine/stadium/match/play/tape';

/** Metres from the middle to the goal line. */
const LINE = 52.5;
const tape = played();
const TOUCH =
	/^(pass|long|cross|shot|dribble|trap|header|chest|tackle|slide|block|throwin|throw|punt|save|catch)$/;
const touches = tape.acts.filter(
	(a) => a.who < 22 && a.at > -1 && a.at < END && TOUCH.test(a.what)
);
const sideOf = (a: Act) => (a.who < 11 ? 0 : 1);
const count = (kind: string) => tape.told.filter((t) => t.kind === kind).length;

/** Every pass with whoever plays the ball next, and whether it reached a man of the same side. */
const passes = touches.flatMap((a, i) => {
	const next = touches[i + 1];
	if (!/^(pass|long|cross)$/.test(a.what) || !next) return [];
	const stop = tape.told.find(
		(t) => t.at >= a.at && /goal|throwin|corner|foul|offside|half|end/.test(t.kind)
	);
	const arrives =
		(!stop || stop.at >= next.at) && sideOf(next) === sideOf(a) && next.what !== 'block';
	return [{ far: Math.hypot(next.x - a.x, next.z - a.z), arrives }];
});

/** Where every shot ends: in somebody's way, in the keeper's hands, over, beside, in the net. */
function ends(): Record<'met' | 'saved' | 'over' | 'beside' | 'in', number> {
	const sum = { met: 0, saved: 0, over: 0, beside: 0, in: 0 };
	const ball = { x: 0, y: 0, z: 0 };
	for (const a of touches) {
		// Heads count as well, close to the goal and towards it.
		const headed = a.what === 'header' && Math.abs(a.x) > 39 && Math.abs(a.z) < 13;
		if (a.what !== 'shot' && !(headed && a.vx * a.x > 0 && Math.hypot(a.vx, a.vz) > 9)) continue;
		const next = touches.find((b) => b.at > a.at);
		for (let s = a.at; s < a.at + 3; s += 0.05) {
			if (next && s >= next.at) {
				sum[/save|catch/.test(next.what) ? 'saved' : 'met']++;
				break;
			}
			tape.ballAt(s, ball);
			if (Math.abs(ball.x) < 52.55) continue;
			const inside = Math.abs(ball.z) < 3.7 && ball.y < 2.5;
			sum[inside ? 'in' : ball.y > 2.4 && Math.abs(ball.z) < 5.5 ? 'over' : 'beside']++;
			break;
		}
	}
	return sum;
}

describe('the football', () => {
	test('three passes of four arrive, half of them over twelve metres and more', () => {
		const share = passes.filter((p) => p.arrives).length / passes.length;
		expect(share).toBeGreaterThan(0.75);
		expect(share).toBeLessThan(0.88);
		const far = passes
			.filter((p) => p.arrives)
			.map((p) => p.far)
			.sort((a, b) => a - b);
		expect(far[far.length >> 1]!).toBeGreaterThan(12);
		expect(far[far.length >> 1]!).toBeLessThan(20);
	});
	test('one side keeps the ball for a while, and seldom loses it to a tackle', () => {
		const held = touches.filter((a) => !/^(header|slide|block|save)$/.test(a.what));
		const changes = held.filter((a, i) => i && sideOf(a) !== sideOf(held[i - 1]!)).length;
		expect(changes).toBeGreaterThan(150);
		expect(changes).toBeLessThan(300);
		expect(touches.filter((a) => /^(tackle|slide)$/.test(a.what)).length).toBeLessThan(60);
	});
	test('shots go over and wide as often as at the keeper, and seldom hit the frame', () => {
		const sum = ends();
		expect(sum.over + sum.beside).toBeGreaterThanOrEqual(8);
		expect(sum.over).toBeGreaterThanOrEqual(4);
		expect(sum.saved).toBeGreaterThanOrEqual(4);
		expect(sum.saved).toBeLessThanOrEqual(11);
		expect(count('post')).toBeLessThanOrEqual(2);
		expect(count('goalkick')).toBeGreaterThanOrEqual(9);
		expect(count('goalkick')).toBeLessThanOrEqual(22);
	});
	test('a ball over the bar stays in the net behind the goal, or with the people above it', () => {
		const shoot = (vx: number, vy: number) => {
			const b = Object.assign(still(40, 3), { vx, vy });
			for (let k = 0; k < 120; k++) {
				fly(b);
				if (b.x > LINE + 0.1) behind(b, false);
			}
			return b;
		};
		const low = shoot(24, 8);
		expect(low.x).toBeLessThan(LINE + 4.1);
		const high = shoot(26, 19);
		expect(high.x).toBeGreaterThan(60);
		expect(high.x).toBeLessThan(80);
		// In somebody's hands, over the step he stands on.
		expect(high.y).toBeGreaterThan(1.8);
		expect(Math.hypot(high.vx, high.vz)).toBeLessThan(0.01);
	});
});
