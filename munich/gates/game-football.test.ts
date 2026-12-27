// Rooftop football: a whole game of a simple robot from the ball in the street to the third goal,
// the same out of the same hands, its limits, and a roof one can climb up to from the street where
// nobody stands inside anything.
import { expect, test } from 'bun:test';
import { airFor } from '../engine/air';
import { around } from '../engine/body';
import { standing, walk } from '../engine/move/walk';
import { newWish } from '../engine/move/wish';
import { Space } from '../engine/move/space';
import { bodiesOf } from '../engine/solid/register';
import { DAY, sunAt } from '../engine/sun';
import { DOWN, LIMITS, Match, NAME } from '../games/rooftop-football/robot';
import { bits, rowOf } from '../games/rooftop-football/roof/pieces';
import { CAGE, floors, GOAL, levels, PLACE, WAY_UP } from '../games/rooftop-football/roof/plan';
import { shapeData } from '../modules/draw/build';
import { game } from '../modules/hostile/bench';
import { GAMES } from '../modules/list';
import { opens } from '../modules/play';
import { blocked, floorsOf, toCity } from '../modules/play/place';
import { asset, ground, outlines } from './read';

const { manifest } = game(NAME);
const MINUTES = 60 * 60;

/** Friends in the goals, in the net or in each other. */
function wrongPlaces({ people, man }: Match): string[] {
	const out: string[] = [];
	const all = [...people.values()];
	all.forEach((a, i) => {
		if (Math.abs(a.x) > 4.45 || Math.abs(a.z) > 6.3) out.push('outside');
		if (blocked(manifest, a, 0.15)) out.push('in a goal');
		for (const b of all.slice(i + 1))
			if (Math.hypot(a.x - b.x, a.z - b.z) < 0.3) out.push('two in one place');
		if (man.plays && man.y > -1 && Math.hypot(a.x - man.x, a.z - man.z) < 0.05) out.push('in you');
	});
	return out;
}

/** Plays a whole game and says what was seen of it. */
async function whole(seed: number, shoots: boolean) {
	const match = await Match.open(seed);
	expect(match.brings()).toBe(true);
	const [wrong, goals] = [[] as string[], [match.score]];
	let [steps, through] = [0, 0];
	for (; steps < 6 * MINUTES && !match.ended; steps++) {
		match.plays(shoots);
		if (match.score.join() !== goals.at(-1)!.join()) goals.push(match.score);
		if (steps % 6 === 0) wrong.push(...wrongPlaces(match));
		const { x, y, z } = match.ball;
		const inside = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z) < 0.16;
		if (y > -1 && y < 1.6 && [...match.people.values()].some(inside)) through++;
		const caged = y > CAGE.high || y < -1 || (Math.abs(x) < CAGE.x && Math.abs(z) < CAGE.z);
		if (!caged && Math.abs(x) < CAGE.x + 0.1 && Math.abs(z) < CAGE.z + 0.1)
			wrong.push('in the net');
	}
	// A led ball that rolls through somebody's legs is seen at once; a foot over it is not.
	expect(through / 60).toBeLessThan(1);
	return { match, wrong: [...new Set(wrong)], goals, seconds: steps / 60 };
}

test('the ball comes down in the street, and whoever carries it up plays to three goals', async () => {
	const { match, wrong, goals, seconds } = await whole(1, true);
	expect(wrong).toEqual([]);
	expect(match.ended).toBe(true);
	expect(match.gifts).toBe(1);
	expect(Math.max(...match.score)).toBe(3);
	// One goal at a time, and it took a while.
	goals.slice(1).forEach(([a, b], i) => expect(a + b).toBe(goals[i]![0] + goals[i]![1] + 1));
	expect(seconds).toBeGreaterThan(15);
	expect(match.told[0]).toContain('Through the yard');
	expect(match.most.broken).toBe(0);
	expect(match.porter.told).toEqual([]);
}, 90_000);

test('who only stands about loses or gets a draw, and it is over after five minutes', async () => {
	const { match, wrong, seconds } = await whole(2, false);
	expect(wrong).toEqual([]);
	expect(match.ended).toBe(true);
	expect(match.gifts).toBe(1);
	expect(seconds).toBeGreaterThan(45);
	// Five minutes of play, and a few seconds after each goal.
	expect(seconds).toBeLessThan(300 + 6 * 8);
}, 90_000);

test('the same hands play the same game, bit for bit', async () => {
	const [a, b, other] = [await Match.open(7), await Match.open(7), await Match.open(8)];
	for (const it of [a, b, other]) {
		it.brings();
		for (let i = 0; i < 20 * 60; i++) it.plays();
	}
	const text = ({ out }: Match) =>
		Bun.hash(Buffer.concat(out.map((m) => new Uint8Array(m.buffer))));
	expect(text(a)).toBe(text(b));
	expect(text(a)).not.toBe(text(other));
}, 90_000);

test('a ball nobody picks up is replaced, and those up there play on', async () => {
	const match = await Match.open(4);
	Object.assign(match.man, { x: 25, z: 25 });
	const heights: number[] = [];
	for (let i = 0; i < 5 * MINUTES; i++) {
		match.next(i % 2 === 0);
		if (i % 60 === 0) heights.push(match.ball.y);
	}
	expect(Math.min(...heights)).toBeLessThan(-DOWN + 1);
	expect(heights.filter((y) => y > -1).length).toBeGreaterThan(60);
	expect(heights.filter((y) => y < -DOWN + 1).length).toBeGreaterThan(20);
	expect(wrongPlaces(match)).toEqual([]);
	expect(match.most.broken).toBe(0);
	// Far under what the door allows: a step here may ask for a tenth of it.
	expect(match.most.requests).toBeLessThan(LIMITS.requests / 10);
	expect(match.most.numbers).toBeLessThan(LIMITS.answer / 10);
}, 90_000);

test('it is an egg: the city names it nowhere, and it is there by day and evening', () => {
	expect(GAMES.some(({ name }) => name === NAME)).toBe(true);
	expect(manifest.way).toBeUndefined();
	expect(manifest.join).toBeUndefined();
	const at = (hour: number, weather: 'clear' | 'snow' = 'clear') =>
		opens(manifest, airFor('winter', weather, hour, sunAt(DAY.winter, hour)));
	expect([at(4), at(12), at(21), at(14, 'snow')]).toEqual([false, true, true, true]);
});

test('one walks from the street through the yard and up the stairs into the cage', () => {
	const height = ground();
	const { list } = outlines();
	const baked = { props: asset('props'), streets: asset('streets') } as never;
	const near = bodiesOf({ height, list, baked }).filter((b) => {
		const { x, z, r } = around(b);
		return Math.hypot(x - PLACE.at[0], z - PLACE.at[1]) < 60 + r;
	});
	const space = new Space(height, list, undefined, near);
	space.rooms.push(floorsOf([manifest], height), floors(height));
	const { base } = levels(height);
	const from = toCity(PLACE, 0, 10);
	const w = standing(from.x, height(from.x, from.z), from.z);
	const wish = Object.assign(newWish(), { ahead: 1 });
	const highest: number[] = [w.y - base];
	for (const [x, z] of WAY_UP) {
		const to = toCity(PLACE, x, z);
		let steps = 0;
		for (; steps < 40 * 60 && Math.hypot(to.x - w.x, to.z - w.z) > 0.15; steps++) {
			w.yaw = Math.atan2(to.x - w.x, w.z - to.z);
			walk(w, wish, 1 / 60, space);
			expect(space.free(w.x, w.y, w.z, 0.2, 1.6)).toBe(true);
		}
		expect([x, z, steps < 40 * 60]).toEqual([x, z, true]);
		highest.push(w.y - base);
	}
	expect(highest[1]).toBeLessThan(-20);
	expect(highest.at(-1)).toBeCloseTo(0, 1);
	// Up there the net holds: whoever runs at it from the middle stays in.
	for (let yaw = 0; yaw < 6.3; yaw += 0.4) {
		const at = toCity(PLACE, 0, 0);
		const one = standing(at.x, base, at.z, yaw + 0.05);
		const runs = Object.assign(newWish(), { ahead: 1, fast: 1 });
		for (let i = 0; i < 300; i++) walk(one, runs, 1 / 60, space);
		expect(one.y).toBeCloseTo(base, 1);
	}
}, 90_000);

test('the roof is drawn with little, and its goals stand where the ball hits them', () => {
	const { base, yard } = levels(ground());
	const triangles = shapeData(rowOf(bits(base - yard))).length / 24;
	expect(triangles).toBeGreaterThan(3000);
	expect(triangles).toBeLessThan(40_000);
	for (const { at, size } of manifest.stands!) {
		expect(Math.abs(at[1]) - size[2] / 2).toBeCloseTo(GOAL.z + 0.05, 1);
		expect(size[0] / 2).toBeCloseTo(GOAL.wide + 0.05, 2);
	}
	// The game's own ball knows the same cage and the same goals.
	const { script } = game(NAME);
	expect(script).toContain(
		`[X, Z, NET, BOARDS] = [${CAGE.x}, ${CAGE.z}, ${CAGE.high}, ${CAGE.bars}]`
	);
	expect(script).toContain(`{ z: ${GOAL.z}, wide: ${GOAL.wide}, high: ${GOAL.high}`);
});
