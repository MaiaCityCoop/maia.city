// Whoever stands before a ride of the fair can ask for it there and then: the line offers it at the
// entrance at any second, also while it turns. One press, and one is walked to the next free seat,
// is told how long it takes, and gets on without another press.
import { describe, expect, test } from 'bun:test';
import { airFor } from '../engine/air';
import { Lines } from '../engine/guest/lines';
import type { Town } from '../engine/guest/travel';
import { Trial } from '../engine/guest/trial';
import { Space } from '../engine/move/space';
import { DAY, sunAt } from '../engine/sun';
import { onField } from '../engine/wiesn/layout';
import { FairRides, roomsOf } from '../engine/wiesn/ride';
import { wiesnLand } from '../engine/wiesn/seam';
import { beforeRide } from '../engine/wiesn/visit/spots';
import { idle, words } from '../ui/move/words';
import { ground } from './read';

const land = wiesnLand(ground());
let stands = true;
const fair = new FairRides(onField(land), () => stands);
const space = new Space(land, []);
space.rooms.push(roomsOf([fair.indoors]));
// As the page has them: engine/guest/index.ts wraps whatever a part of the city lets one ride.
const rides = new Lines(fair);
const townAt = (hour: number): Town => {
	const air = airFor('autumn', 'clear', hour, sunAt(DAY.autumn, hour));
	return { space, air, offers: [rides], yards: [] };
};
/** Where one stands before a ride, `back` metres out into the street and `aside` along it. */
function before({ ride, into }: (typeof fair.all)[number], back = 0, aside = 0) {
	const { elements: e } = into;
	const [x, , z] = ride.way[0]!;
	const at = (a: number, b: number) => ({
		x: e[0]! * a + e[8]! * b + e[12]!,
		z: e[2]! * a + e[10]! * b + e[14]!
	});
	const away = ride.name === 'wheel' ? -back : back;
	const here = at(x + aside, z + away);
	return { ...here, y: land(here.x, here.z), yaw: Math.atan2(e[12]! - here.x, here.z - e[14]!) };
}
const says = (go: Trial) => words(go.t.say);

describe('every ride', () => {
	for (const standing of fair.all) {
		const { ride } = standing;
		test(`${ride.sign}: is offered at its entrance at any second, and one press is enough`, () => {
			for (const time of [40, 77, 131, 260]) {
				const go = new Trial(townAt(15), time, before(standing, time % 5), 1 / 15);
				go.step();
				expect(says(go)).toBe(`Ride the ${ride.sign}`);
				expect(idle(go.t.say)).toBe(false);
				go.press().step();
				if (!go.t.on) expect(says(go)).toMatch(/^Next free seat|^Going to your seat/);
				// The longest any of them keeps one waiting, and the way there.
				expect(go.until(() => !!go.t.on && !go.t.on.climb, 175)).toBe(true);
				expect(go.t.on!.ride.id).toBe(`fair ${ride.name}`);
				expect(go.seen.wrong).toEqual([]);
			}
		}, 60_000);
	}
	test('is offered where the menu sets one down', () => {
		let at = { x: 0, z: 0 };
		for (const _ of fair.all) {
			const spot = beforeRide(at, land);
			at = spot;
			const go = new Trial(townAt(15), 63, spot);
			go.step();
			expect(says(go)).toMatch(/^Ride the /);
		}
	});
});

describe('whoever waits', () => {
	const wheel = fair.all.find((s) => s.ride.name === 'wheel')!;
	// The second at which it has just set off for its long round.
	const late = 222;
	test('is told how long, sees it get less, and may look around', () => {
		const go = new Trial(townAt(15), late, before(wheel), 1 / 15);
		go.step();
		go.press().go(20);
		const told = () => Number(/(\d+) seconds/.exec(says(go))?.[1]);
		const first = told();
		expect(first).toBeGreaterThan(40);
		const { yaw } = go.t.m.walker;
		go.go(1, { turn: 0.05 });
		expect(Math.abs(go.t.m.walker.yaw - yaw)).toBeGreaterThan(0.4);
		go.go(20);
		expect(told()).toBeLessThan(first - 12);
		expect(told() % 5).toBe(0);
	});
	test('leaves the queue by walking off or with the key', () => {
		for (const wish of [{ ahead: -1 }, { act: true }]) {
			const go = new Trial(townAt(15), late, before(wheel), 1 / 15);
			go.step();
			go.press().go(15);
			go.step(wish);
			go.go(1);
			expect(says(go)).toBe(`Ride the ${wheel.ride.sign}`);
			expect(go.until(() => !!go.t.on, 150)).toBe(false);
		}
	});
	test('is sent home by the night, and offered nothing where no fair stands', () => {
		const go = new Trial(townAt(3), 60, before(wheel));
		go.step();
		expect(says(go)).toBe('The rides run from ten in the morning to half past eleven at night');
		expect(idle(go.t.say)).toBe(true);
		stands = false;
		const none = new Trial(townAt(15), 60, before(wheel));
		none.step();
		expect(says(none)).toBe('');
		stands = true;
	});
});
