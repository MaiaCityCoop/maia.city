// A visit to the derby on foot: from the tram stop on the pavement to the gate, up the stairs, along
// the row, down on a free seat with the one key, a look round, up again and out. Nobody ever jumps,
// goes through a wall or through somebody who sits there.
import { describe, expect, test } from 'bun:test';
import { readStands } from '../engine/lines';
import { SOLD_OUT } from '../engine/stadium/crowd/when';
import { CENTRE, LEVEL, toCity, toStadium, TURN } from '../engine/stadium/plan/frame';
import { EYES, everyPlace, lot, type Place } from '../engine/stadium/plan/places';
import { type Leg, wayTo } from '../engine/stadium/plan/walk';
import { stadiumRooms } from '../engine/stadium/seam';
import { beforeGate, stadiumSeats } from '../engine/stadium/sit';
import { words } from '../ui/move/words';
import { asset } from './read';
import { type Dot, inCity, space, street, Visit } from './stadium-walk';

/** Twenty minutes into the match at two o'clock: everybody has come, and nobody fetches beer. */
const [HOUR, TIME] = [14, 1200];
const free = everyPlace().filter((p) => lot(p, 1) >= SOLD_OUT);
const legsTo = (p: Place): Leg[] => wayTo(p).slice(0, -1);
/** Metres one goes along the row, past the knees of the others. */
const along = (p: Place) => legsTo(p).filter(({ what }) => what === 'row').length;
const pavement = (legs: readonly Leg[]) => {
	const [a, b] = [inCity(legs[0]!), inCity(legs[1]!)];
	return { ...a, yaw: Math.atan2(b.x - a.x, -(b.z - a.z)) };
};
/** What the line on the screen says. */
const line = (v: Visit) => words(v.trial.t.m.hint as never);

/** Sits down before the seat one has come to, looks round and gets up again. */
function sits(v: Visit, p: Place): void {
	const { t } = v.trial;
	const name = `${p.stand} ${p.row} ${p.n}`;
	expect([name, line(v)]).toEqual([name, 'Sit down here']);
	v.press();
	expect([name, !!t.on]).toEqual([name, true]);
	const seat = t.on!.ride;
	expect(seat.id).toBe(`seat ${name}`);
	v.rest(3);
	const { cam } = t.m;
	expect(cam.y - LEVEL - p.y).toBeCloseTo(EYES.seat, 1);
	const [x, z] = toCity(p.x, p.z);
	expect(Math.hypot(cam.x - x, cam.z - z)).toBeLessThan(0.2);
	// One sits down facing the grass, and turns the head to both sides.
	const ahead = p.face + TURN;
	expect(Math.cos(cam.yaw - ahead)).toBeGreaterThan(0.97);
	for (const way of [-1, 1]) {
		v.rest(0.6, { turn: way * 0.06 });
		expect(Math.sin(cam.yaw - ahead) * way).toBeGreaterThan(0.5);
		v.rest(0.6, { turn: -way * 0.06 });
	}
	expect(line(v)).toBe('Stand up');
	v.press();
	v.rest(2.2);
	expect([name, t.on]).toEqual([name, null]);
	// On one's own row again, and not in the lap of the row below.
	expect([name, Math.abs(v.feet.y - LEVEL - p.y) < 0.02]).toEqual([name, true]);
	const [a, b] = toStadium(v.feet.x, v.feet.z);
	expect(Math.hypot(a - p.x, b - p.z)).toBeLessThan(0.75);
}

describe('a visit to the derby', () => {
	test('leads from the tram stop along the pavement, through the gate to a seat and back', () => {
		const stop = readStands(asset('lines') as never).find(
			(s) => s.name === 'Tegernseer Landstraße' && s.calls.some(({ way }) => way.kind === 'tram')
		)!;
		const p = free.find((q) => q.stand === 'long' && q.row === 9 && along(q) < 4)!;
		const legs = legsTo(p);
		const gate = inCity(legs[0]!);
		const from = near(stop.x, stop.z);
		const way = street(from, gate);
		const metres = way.reduce(
			(m, q, i) => (i ? m + Math.hypot(q.x - way[i - 1]!.x, q.z - way[i - 1]!.z) : 0),
			0
		);
		expect(metres).toBeWithin(60, 320);
		const v = new Visit({ ...from, yaw: 0 }, HOUR, TIME);
		v.follow(way);
		v.follow(legs.map(inCity));
		expect(v.wrong).toEqual([]);
		sits(v, p);
		v.follow([...legs.map(inCity)].reverse());
		v.follow([...way].reverse());
		expect(v.wrong).toEqual([]);
		expect(v.trial.seen.jump).toBeLessThan(0.08);
		expect(Math.hypot(v.feet.x - from.x, v.feet.z - from.z)).toBeLessThan(1);
	}, 120_000);

	test('ends on twenty different seats, and each one lets go again', () => {
		const near = free.filter((p) => p.kind === 'seat').filter((p) => along(p) < 5);
		const picked = Array.from(
			{ length: 20 },
			(_, i) => near[Math.floor((i * near.length) / 20 + 3)]!
		);
		expect(new Set(picked.map((p) => p.stand))).toEqual(new Set(['long', 'main']));
		for (const p of picked) {
			const legs = legsTo(p);
			const v = new Visit(pavement(legs), HOUR, TIME);
			v.follow(legs.map(inCity));
			expect([p.stand, p.row, p.n, v.wrong]).toEqual([p.stand, p.row, p.n, []]);
			sits(v, p);
			v.follow([...legs.map(inCity)].reverse().slice(0, 12));
			expect(v.wrong).toEqual([]);
			expect(v.trial.seen.jump).toBeLessThan(0.08);
		}
	}, 120_000);
});

describe('on a day without football', () => {
	test('every seat is there for whoever walks in', () => {
		const seats = everyPlace().filter((p) => p.kind === 'seat' && lot(p, 1) >= 0.01);
		for (let i = 0; i < 20; i++) {
			const p = seats[Math.floor(((i * 0.618034 + 0.31) % 1) * seats.length)]!;
			const [from, to] = legsTo(p).slice(-2).map(inCity) as [Dot, Dot];
			const v = new Visit({ ...from, yaw: 0 }, 11, 60);
			v.follow([to]);
			expect([p.stand, p.row, p.n, v.wrong]).toEqual([p.stand, p.row, p.n, []]);
			sits(v, p);
		}
	}, 120_000);

	test('before the match only a seat that nobody comes for soon', () => {
		const { throng } = stadiumSeats;
		throng.to(0, 13.5);
		for (const p of everyPlace()) if (throng.spare(p)) expect(throng.here(p)).toBe(false);
		const spare = everyPlace().filter(throng.spare);
		throng.to(599, 13.5);
		expect(spare.some(throng.here)).toBe(false);
	});
});

describe('without a seat', () => {
	test('stands in the curve among the others', () => {
		const curve = free.filter((p) => p.stand === 'west' && along(p) < 2 && p.row > 3);
		expect(curve.length).toBeGreaterThan(3);
		for (const p of [curve[0]!, curve[curve.length >> 1]!, curve.at(-1)!]) {
			// To the end of the stairs beside the row: into a full row nobody gets.
			const legs = legsTo(p).filter(({ what }) => what !== 'row');
			const v = new Visit(pavement(legs), HOUR, TIME);
			v.follow(legs.map(inCity));
			expect([p.row, p.n, v.wrong]).toEqual([p.row, p.n, []]);
			expect(v.nearest).toBeWithin(0.28, 1.1);
			// Nobody is asked to sit where all stand.
			expect(v.trial.t.say.does).toBe('');
		}
	}, 120_000);

	test('may walk on the grass when nobody plays, and not during the match', () => {
		const way = [
			[62, 0, 53],
			[33.8, 0, 53],
			[33.8, 0, 39.6],
			[29.3, 0, 39.2],
			[29.3, 0, 35.4],
			[20, 0, 20],
			[0, 0, 0]
		].map(([x, y, z]): Dot => inCity({ x: x!, y: y!, z: z! }));
		const from = { ...way[0]!, yaw: 0 };
		const early = new Visit(from, 11, 0);
		expect(early.follow(way.slice(1))).toBe(true);
		expect(early.wrong).toEqual([]);
		expect(Math.hypot(early.feet.x - CENTRE[0], early.feet.z - CENTRE[1])).toBeLessThan(0.5);
		const late = new Visit(from, HOUR, TIME);
		expect(late.follow(way.slice(1))).toBe(false);
	});

	test('has the open sky over the grass and the curve, and a roof over the seats', () => {
		const roofed = (x: number, y: number, z: number) => {
			const q = inCity({ x, y, z });
			return space.roofed(q.x, q.y, q.z);
		};
		expect(roofed(0, 0, 0)).toBe(false);
		const on = (stand: string) => everyPlace().filter((p) => p.stand === stand && p.row === 6)[40]!;
		for (const stand of ['west', 'east']) expect(roofed(...at(on(stand)))).toBe(false);
		for (const stand of ['long', 'main']) expect(roofed(...at(on(stand)))).toBe(true);
	});

	test('can begin before the gate, for whoever asks to be taken there', () => {
		const { x, y, z } = beforeGate();
		expect(Math.abs(space.floor(x, y, z) - y)).toBeLessThan(0.05);
		expect(space.free(x, y, z, 0.3, 1.8)).toBe(true);
		expect(stadiumRooms.free(x, y, z)).not.toBe(false);
	});
});

const at = ({ x, y, z }: Place): [number, number, number] => [x, y, z];

/** The nearest pavement round a stop: trams halt in the middle of the street. */
function near(x: number, z: number): Dot {
	for (let r = 0; r < 14; r += 0.5)
		for (let k = 0; k < 16; k++) {
			const [a, b] = [x + Math.sin(k) * r, z + Math.cos(k) * r];
			const y = space.height(a, b);
			if (!space.driven(a, b) && space.free(a, y, b, 0.5, 1.8)) return { x: a, y, z: b };
		}
	throw new Error('no pavement at the stop');
}
