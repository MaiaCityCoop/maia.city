// The visitor of the fair, on their own feet: from the central street through the door of every tent,
// along the aisles and up to the balcony, down on a free bench, up again and out, never through a
// wall, a table or a person; a litre that comes, is clinked and drunk; and every ride once. In the
// other seasons the field is empty and answers nothing.
import { beforeAll, describe, expect, test } from 'bun:test';
import { Matrix4 } from 'three';
import { airFor } from '../engine/air';
import type { Offer } from '../engine/guest/offer';
import type { Town } from '../engine/guest/travel';
import { Trial } from '../engine/guest/trial';
import { Space, STEP } from '../engine/move/space';
import { newCam, swing } from '../engine/move/wish';
import type { Yard } from '../engine/move/yard';
import { DAY, sunAt } from '../engine/sun';
import { MUG } from '../engine/wiesn/inside/life/mug';
import * as plan from '../engine/wiesn/inside/plan';
import { onField } from '../engine/wiesn/layout';
import { FairRides, roomsOf } from '../engine/wiesn/ride';
import { wiesnLand } from '../engine/wiesn/seam';
import { TENTS, type Tent } from '../engine/wiesn/site';
import { EYES, type Seat, tentSeats } from '../engine/wiesn/visit/benches';
import { glassAt, newGlass } from '../engine/wiesn/visit/gesture';
import { mugAt } from '../engine/wiesn/visit/mug';
import { serviceFor } from '../engine/wiesn/visit/serve';
import { beforeRide, beforeTent } from '../engine/wiesn/visit/spots';
import { DRAUGHT, GULPS, HANDED, Tab, tab, TOAST } from '../engine/wiesn/visit/tab';
import { words } from '../ui/move/words';
import { swayFrom } from '../ui/move/beer';
import { ground } from './read';

const land = wiesnLand(ground());
let stands = true;
const there = () => stands;
const fair = new FairRides(onField(land), there);
const space = new Space(land, []);
space.rooms.push(roomsOf([fair.indoors, plan.tentRooms(land, there)]));
const yards = [tentSeats.throng] as unknown as Yard[];
const townAt = (hour: number): Town => {
	const air = airFor('autumn', 'clear', hour, sunAt(DAY.autumn, hour));
	const aside: Town['aside'] = (at, dt) => tentSeats.throng.aside(at, dt, space);
	return { ...{ space, air, offers: [fair, tentSeats], yards, aside } };
};
beforeAll(() => tentSeats.opens(land, there));

type At = { x: number; z: number };
/** Ten free places all over a hall: both sides, near and far, boxes, balconies and gallery. */
function tenOf(tent: Tent): Seat[] {
	const all = tentSeats.seatsOf(tent);
	const zone = (s: Seat) => s.hall.tables[s.place.table]!.zone;
	const one = (name: string) => all.filter((s) => zone(s) === name);
	const out = ['box', 'balcony', 'gallery'].flatMap((name) => [one(name)[0]!, one(name).at(-1)!]);
	const rest = all.filter((s) => !out.includes(s));
	for (let i = 0; out.length < 10; i++) out.push(rest[Math.floor(((i + 0.5) * rest.length) / 4)]!);
	return out;
}

const inCity = (tent: Tent, way: readonly plan.Pt[]): At[] =>
	way.map(([u, v]) => {
		const [x, z] = plan.hallToCity(tent, u, v);
		return { x, z };
	});

/** The least room between the walker and anybody on their feet. */
let nearest = Infinity;
/** A step ahead on the way from one point to the next: whoever has stepped aside comes back to it. */
function ahead(a: At, b: At, w: At): At {
	const long = Math.hypot(b.x - a.x, b.z - a.z);
	if (long < 0.01) return b;
	const gone = ((w.x - a.x) * (b.x - a.x) + (w.z - a.z) * (b.z - a.z)) / long;
	const s = Math.min(Math.max(gone, 0) + 1, long) / long;
	return { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s };
}
/** Walks along a way as somebody does who sees where they go; steps aside for whoever comes. */
function follows(go: Trial, way: readonly At[], done = () => false): boolean {
	const w = go.t.m.walker;
	for (const [i, to] of way.entries()) {
		const last = i === way.length - 1;
		let [stuck, best] = [0, Infinity];
		for (;;) {
			if (done()) return true;
			const far = Math.hypot(to.x - w.x, to.z - w.z);
			if (far < (last ? 0.12 : 0.3)) break;
			stuck = far < best - 0.01 ? 0 : stuck + go.dt;
			best = Math.min(best, far);
			// A few seconds behind somebody with ten glasses are no wall; forty are.
			if (stuck > 40) return false;
			const next = ahead(way[Math.max(i - 1, 0)]!, to, w);
			const turn = swing(w.yaw, Math.atan2(next.x - w.x, w.z - next.z));
			const side = stuck > 1 ? (Math.floor(stuck / 2) % 2 ? 0.8 : -0.8) : 0;
			const slow = last && far < 0.5 ? 0.35 : 1;
			go.step({ turn, ahead: Math.cos(turn) * slow, side });
			tentSeats.throng.around(w.x, w.z, 1.5, (x, y, z) => {
				if (Math.abs(y - w.y) < 1.5) nearest = Math.min(nearest, Math.hypot(x - w.x, z - w.z));
			});
			// People may come up to somebody who stands: they are asked above, walls and tables here.
			const { crowded } = space;
			space.crowded = 0;
			if (!space.free(w.x, w.y + 0.05, w.z, 0.2, 1.7)) throw new Error(`in a wall: ${w.x} ${w.z}`);
			space.crowded = crowded;
		}
	}
	return true;
}

describe('every tent', () => {
	for (const tent of TENTS)
		test(`${tent.name}: in by the door, down on ten benches, up again and out`, () => {
			nearest = Infinity;
			const spot = beforeTent(
				{ x: plan.hallToCity(tent, 0, 9)[0], z: plan.hallToCity(tent, 0, 9)[1] },
				land
			);
			expect(Math.hypot(spot.x, spot.z)).toBeGreaterThan(0);
			for (const [n, seat] of tenOf(tent).entries()) {
				const way = inCity(tent, plan.wayTo(seat.hall, seat.place));
				// Every other one in the evening, when everybody is there.
				const town = townAt(n % 2 ? 19.5 : 13);
				const [from] = way;
				const y = land(from!.x, from!.z);
				const go = new Trial(town, 3000 + n * 977, { ...from!, y, yaw: 0 }, 1 / 20);
				const name = `${seat.offer.id} ${seat.hall.tables[seat.place.table]!.zone}`;
				expect([name, follows(go, way)]).toEqual([name, true]);
				expect(
					Math.abs(go.t.m.walker.y - (land(...plan.hallToCity(tent, 0, 0)) + seat.place.y))
				).toBeLessThan(0.1);
				expect([name, go.until(() => go.t.say.does === 'board', 3)]).toEqual([name, true]);
				expect(words(go.t.say)).toBe('Sit down at the table');
				go.press();
				expect([name, go.until(() => !!go.t.on && !go.t.on.climb, 5)]).toEqual([name, true]);
				expect(go.t.on!.ride.kind).toBe('bench');
				go.go(1);
				const { cam } = go.t.m;
				const floor = land(...plan.hallToCity(tent, 0, 0)) + seat.place.y;
				expect(Math.abs(cam.y - floor - EYES)).toBeLessThan(0.05);
				// Up by walking off, and out again the way one came.
				go.step({ ahead: 1 });
				go.go(0.2, { ahead: 1 });
				expect([name, go.until(() => !go.t.on, 6, { ahead: 1 })]).toEqual([name, true]);
				const back = [...way].reverse();
				expect([name, follows(go, n < 2 || n > 7 ? back : back.slice(0, 2))]).toEqual([name, true]);
				expect(go.seen.wrong).toEqual([]);
				expect(go.seen.jump).toBeLessThan(0.12);
			}
			// Shoulders may brush, bodies do not go through each other.
			expect(nearest).toBeGreaterThan(0.3);
		}, 120_000);
});

/** The one place at which the litre is tried. */
const tent = TENTS[0]!;
const seat = () => tentSeats.seatsOf(tent)[24]!;

describe('a litre', () => {
	test('is ordered, brought, clinked and drunk with the one key', () => {
		const { place, hall } = seat();
		const way = inCity(tent, plan.wayTo(hall, place).slice(-2));
		const start = { ...way[0]!, y: land(...plan.hallToCity(tent, 0, 0)) + plan.FLOOR, yaw: 0 };
		const go = new Trial(townAt(18), 5000, start);
		follows(go, way);
		go.until(() => go.t.say.does === 'board', 3);
		go.press();
		expect(go.until(() => go.t.say.does === 'order', 5)).toBe(true);
		expect(words(go.t.say)).toBe('Order a litre');
		go.press();
		go.step();
		expect(words(go.t.say)).toBe('Your litre is on its way');
		const asked = go.time;
		expect(go.until(() => go.t.say.does === 'clink', 40)).toBe(true);
		expect(go.time - asked).toBeLessThan(30);
		expect(go.time - asked).toBeGreaterThan(4);
		go.press();
		go.go(TOAST + 0.2);
		for (let i = 1; i < GULPS; i++) {
			expect(go.t.say.does).toBe('drink');
			const before = tab.level(go.time);
			go.press();
			go.go(DRAUGHT + 0.2);
			expect(tab.level(go.time)).toBeLessThan(before - 0.05);
		}
		expect(tab.level(go.time)).toBeCloseTo(0, 5);
		expect(go.t.say.does).toBe('again');
		expect(tab.merry(go.time)).toBeGreaterThan(0.1);
		// It wears off within some minutes of the city's clock.
		expect(tab.merry(go.time + 900)).toBeLessThan(0.01);
	});
	test('is never in the air, in the table or through the face', () => {
		const { place, hall } = seat();
		const own = new Tab();
		own.does('order', hall, place, 100);
		const { comes } = own.cup!.service;
		own.does('clink', hall, place, comes + 3);
		own.does('drink', hall, place, comes + 12);
		const g = newGlass();
		expect(glassAt(own, comes - 0.1, g)).toBe(false);
		let [lips, met] = [Infinity, Infinity];
		const last = [0, 0, 0];
		for (let t = comes + HANDED; t < comes + 20; t += 1 / 60) {
			expect(glassAt(own, t, g)).toBe(true);
			const [x, y, z] = g.foot;
			// Over the boards it stands on them or above them.
			expect(y).toBeGreaterThan(plan.TABLE.high - 0.001);
			if (g.stands) expect(Math.abs(y - plan.TABLE.high)).toBeLessThan(0.02);
			const [c, s] = [Math.cos(g.tip), Math.sin(g.tip)];
			const rim = [x, y + c * MUG.high, z + s * MUG.high];
			lips = Math.min(lips, Math.hypot(rim[0]!, rim[1]! - EYES + 0.088, rim[2]! + 0.17));
			met = Math.min(met, z);
			// The eyes are 7 cm before the bench's middle: the rim stays before them.
			expect(rim[2]! - Math.abs(c) * MUG.r).toBeLessThan(-0.1);
			if (t > comes + HANDED + 0.1)
				expect(Math.hypot(x - last[0]!, y - last[1]!, z - last[2]!) * 60).toBeLessThan(2.2);
			[last[0], last[1], last[2]] = [x, y, z];
		}
		expect(lips).toBeLessThan(MUG.r + 0.02);
		expect(met).toBeLessThan(-0.53);
	});
});

describe('the litre in the city', () => {
	test('comes with somebody who walks there on firm ground, to every free place', () => {
		for (const { place, hall } of TENTS.flatMap((t) => tentSeats.seatsOf(t))) {
			const s = serviceFor(hall, place, 1234.5);
			expect(s.comes - s.begins).toBeLessThan(17);
			expect(s.ends).toBeGreaterThan(s.comes);
			let was: readonly [number, number, number] | undefined;
			for (const at of s.at) {
				const [x, y, z] = at;
				expect(Math.abs((plan.floorAt(hall, x, y + 0.05, z) ?? -9) - y)).toBeLessThan(0.02);
				expect(plan.free(hall, x, y, z)).toBe(true);
				if (was) {
					expect(Math.hypot(x - was[0], z - was[2])).toBeLessThan(0.56);
					expect(Math.abs(y - was[1])).toBeLessThan(STEP);
				}
				was = at;
			}
		}
	});
	test('stands in the city where the walker sits, and the same second shows the same', () => {
		const { place, hall, offer } = seat();
		offer.does!('order', 9000);
		const t = tab.cup!.service.comes + 5;
		const [a, b] = [new Matrix4(), new Matrix4()];
		expect(mugAt(t, a)).toBe(true);
		mugAt(t + 400, b);
		mugAt(t, b);
		expect(b.elements).toEqual(a.elements);
		expect(Math.abs(a.determinant() - 1)).toBeLessThan(1e-6);
		const [x, z] = plan.hallToCity(tent, place.x, place.z);
		expect(Math.hypot(a.elements[12]! - x, a.elements[14]! - z)).toBeLessThan(0.75);
		expect(hall.tent).toBe(tent);
	});
	test('makes the picture sway a little and never far, and one setting stops it', () => {
		const { place, hall } = seat();
		const own = new Tab();
		let t = 0;
		for (let n = 0; n < 5; n++) {
			own.does('order', hall, place, t);
			t = own.cup!.service.comes + 2;
			for (let i = 0; i < GULPS; i++) own.does('drink', hall, place, (t += DRAUGHT + 0.1));
			t += DRAUGHT + 1;
		}
		expect(own.merry(t)).toBeGreaterThan(0.4);
		expect(own.blur(t)).toBeGreaterThan(0.5);
		expect(own.blur(t)).toBeLessThanOrEqual(3);
		const cam = newCam();
		let [most, fast, was] = [0, 0, 0];
		for (let s = t; s < t + 60; s += 1 / 30) {
			Object.assign(cam, newCam());
			own.moves(cam, s);
			most = Math.max(most, Math.abs(cam.yaw), Math.abs(cam.roll), Math.abs(cam.pitch));
			if (s > t) fast = Math.max(fast, Math.abs(cam.roll - was) * 30);
			was = cam.roll;
		}
		expect(most).toBeGreaterThan(0.01);
		expect(most).toBeLessThan(0.07);
		expect(fast).toBeLessThan(0.08);
		own.sways = false;
		Object.assign(cam, newCam());
		own.moves(cam, t);
		expect([cam.yaw, cam.pitch, cam.roll, own.blur(t)]).toEqual([0, 0, 0, 0]);
		expect([swayFrom(null, true), swayFrom(null, false), swayFrom('on', true)]).toEqual([
			'off',
			'on',
			'on'
		]);
	});
	test('is not to be had before ten or after the last round', () => {
		const { place } = seat();
		const own = new Tab();
		expect(own.asks(place, 0, 9.5)).toBe('');
		expect(own.asks(place, 0, 22.7)).toBe('');
		expect(own.asks(place, 0, 12)).toBe('order');
	});
});

describe('every ride', () => {
	for (const { ride, into } of fair.all)
		test(`${ride.sign}: from the street, once round, and off`, () => {
			const way = ride.way.map(([x, y, z]) => {
				const { elements: e } = into;
				return {
					x: e[0]! * x + e[4]! * y + e[8]! * z + e[12]!,
					z: e[2]! * x + e[6]! * y + e[10]! * z + e[14]!
				};
			});
			const at = { ...way[0]!, y: land(way[0]!.x, way[0]!.z), yaw: 0 };
			const go = new Trial(townAt(17), 40, at, 1 / 20);
			const says = () => go.t.say.does === 'board' && !go.t.on;
			// Some doors stand open already and take whoever walks into them.
			follows(go, way, () => !!go.t.on);
			const cycle = (ride.numbers.lasts + 60) * 1.4;
			expect(go.until(() => says() || !!go.t.on, cycle)).toBe(true);
			if (!go.t.on) go.press();
			expect(go.until(() => !!go.t.on && !go.t.on.climb, 8)).toBe(true);
			expect(go.t.on!.ride.kind).toBe(ride.kind);
			let shut = false;
			const done = () => (shut ||= go.t.say.does !== 'leave') && go.t.say.does === 'leave';
			expect(go.until(done, cycle)).toBe(true);
			go.press();
			expect(go.until(() => !go.t.on, 8)).toBe(true);
			expect(go.seen.wrong).toEqual([]);
		}, 60_000);
});

describe('take me to', () => {
	test('a tent stands one before a door, a ride before its entrance, each time another', () => {
		for (const [to, n] of [
			[beforeTent, TENTS.length],
			[beforeRide, fair.all.length]
		] as const) {
			let at = to({ x: 0, z: 0 }, land);
			const seen = new Set<string>();
			for (let i = 0; i < n; i++) {
				seen.add(`${at.x.toFixed(1)} ${at.z.toFixed(1)}`);
				expect(space.free(at.x, at.y, at.z, 0.28, 1.75)).toBe(true);
				at = to(at, land);
			}
			expect(seen.size).toBe(n);
		}
	});
	test('in the other seasons nothing is there, and nothing is asked further', () => {
		const spot = beforeTent({ x: 0, z: 0 }, land);
		const out: Offer[] = [];
		const [x, z] = plan.hallToCity(TENTS[0]!, 0, -20);
		stands = false;
		tentSeats.to(5, 15);
		expect(tentSeats.near(5, x, land(x, z), z, 7, out)).toBe(0);
		expect(fair.near(5, x, land(x, z), z, 7, out)).toBe(0);
		space.crowded = 0;
		tentSeats.throng.crowd(space, x, z);
		expect(space.crowded).toBe(0);
		expect(space.free(spot.x, spot.y, spot.z, 0.28, 1.75)).toBe(true);
		stands = true;
	});
});
