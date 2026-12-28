// Whoever is on foot lets a tram pass: they stop at the edge of its way, line up there, go over
// before it if that is safe, and catch up afterwards. The tram rings and stops only for those who
// are on its rails already, and for the one who walks through the city by themselves.
import { describe, expect, test } from 'bun:test';
import { someone } from '../engine/people/crowd';
import type { Ways } from '../engine/people/loops';
import type { Behind } from '../engine/people/plan/behind';
import { Waiters } from '../engine/people/plan/behind';
import { People } from '../engine/people/table';
import { Folk } from '../engine/traffic/folk';
import { BUS_BRAKES, CAR_BRAKES, TRAM_BRAKES, Yield } from '../engine/traffic/folk/yield';
import type { Paths, Spot } from '../engine/traffic/network/paths';
import { EDGE, OFF, ON, PACE, pass, STEP, street } from './on-foot';

describe('somebody on foot who comes to the rails', () => {
	test('waits at the edge until the tram is through, and is back in time afterwards', () => {
		const s = street([{ at: 40 }]);
		let far = 0;
		// It is there after ten seconds and over after eighteen.
		pass(
			s,
			18,
			(t) => 10 - t,
			() => (far = Math.max(far, s.waiting.spot(0, 0)))
		);
		expect(far).toBeGreaterThan(EDGE - 0.2);
		expect(far).toBeLessThanOrEqual(EDGE + 0.01);
		expect(s.now.gait[0]).toBeLessThan(0.05);
		pass(s, 60, () => Infinity);
		expect(s.now.late[0]).toBe(0);
		expect(s.now.gait[0]).toBe(1);
		expect(s.waiting.behind[0]).toBe(0);
	});

	test('goes over before it when there is time', () => {
		const s = street([{ at: 45 }]);
		pass(s, 12, (t) => 11 - t);
		expect(s.now.late[0]).toBe(0);
		expect(s.waiting.spot(0, 0)).toBeGreaterThan(OFF + 0.8);
	});

	test('goes on when they are on the rails already', () => {
		const s = street([{ at: 51 }]);
		pass(s, 4, () => 1);
		expect(s.now.late[0]).toBe(0);
	});

	test('waits with those they walk with, and nobody walks into them from behind', () => {
		const s = street([{ at: 47, tail: 0.8 }, { at: 45, tail: 0.8 }, { at: 40 }, { at: 30 }]);
		let near = Infinity;
		const spot = (i: number) => s.waiting.spot(0, i);
		pass(
			s,
			25,
			() => 0,
			() => {
				for (let i = 1; i < 4; i++)
					near = Math.min(near, spot(i) - s.rounds.tail[i]! - spot(i - 1));
			}
		);
		expect(near).toBeGreaterThan(0.85);
		// The first of them stands at the edge, and all four stand.
		expect(spot(3)).toBeLessThanOrEqual(EDGE + 0.01);
		for (let i = 0; i < 4; i++) expect(s.now.gait[i]).toBeLessThan(0.05);
	});
});

describe('several who come to the rails', () => {
	/** The same street with a second crossing behind the rails, which is claimed for some seconds. */
	const second = (parties: { at: number }[], edge: number, seconds: number) => {
		const s = street(parties);
		const { rounds, now } = s;
		Object.assign(rounds.on, { loop: [0, 0], l0: [ON, edge + 0.6], l1: [OFF, edge + 4] });
		Object.assign(rounds, { edge: [EDGE, edge], over: [OFF + 0.8 - EDGE, 5] });
		Object.assign(rounds, { beds: [[EDGE, OFF + 0.8 - EDGE, edge, 5]] });
		const { waiting } = new Folk(rounds, now);
		for (let n = 0; n < seconds / STEP; n++) {
			waiting.look();
			waiting.claim(1, 0);
			waiting.step();
			now.clock[0]!++;
		}
		return { ...s, waiting };
	};

	test('do not follow others onto rails on which they would have to stand', () => {
		// The first two wait a metre behind the rails; the third has no room there.
		const s = second([{ at: 56.4 }, { at: 55.4 }, { at: 40 }], 56.4, 20);
		expect(s.waiting.spot(0, 0)).toBeLessThanOrEqual(EDGE + 0.01);
		expect(s.now.gait[0]).toBeLessThan(0.05);
		pass(s, 120, () => Infinity);
		expect([...s.now.late]).toEqual([0, 0, 0]);
	});

	test('go over only as many as there is room for behind the rails', () => {
		const s = second(
			[57, 48.5, 47, 45.5, 44, 42].map((at) => ({ at })),
			58,
			40
		);
		const all = [...s.now.late].map((_, i) => s.waiting.spot(0, i));
		expect(all.filter((m) => m > OFF).length).toBe(4);
		expect(all.filter((m) => m <= EDGE + 0.01).length).toBe(2);
	});

	test('does the same whenever the same second comes', () => {
		const run = () => {
			const s = street([{ at: 40 }, { at: 43 }, { at: 95 }]);
			pass(s, 30, (t) => (t < 20 ? 8 - t : Infinity));
			return [...s.now.late, ...s.now.gait];
		};
		expect(run()).toEqual(run());
	});
});

/** A straight way of 100 m to the east. */
const straight = {
	length: [100],
	at: (_path: number, s: number, out: Spot) =>
		Object.assign(out, { x: s, y: 0, z: 0, dx: 1, dz: 0 })
} as unknown as Paths;

describe('a tram', () => {
	/** Metres until it has to stop with its nose 20 m before the crossing, at walking pace or faster. */
	const stops = (parties: { at: number }[], v = 5) => {
		const s = street(parties);
		s.waiting.look();
		const y = new Yield(s.folk, straight);
		y.begin(0, TRAM_BRAKES, v, 8, 37, 0).behind(90, 40);
		y.pass(0, -18);
		return { stop: y.stop, claimed: s };
	};

	test('drives on past those who wait at the edge or come to it', () => {
		expect(stops([{ at: EDGE }, { at: 48 }, { at: 46 }]).stop).toBe(Infinity);
	});

	test('stops before whoever is on the rails and will not be over them in time', () => {
		expect(stops([{ at: 49.8 }]).stop).toBeLessThan(20);
		expect(stops([{ at: 53 }]).stop).toBe(Infinity);
	});

	test('tells those at the edge that it comes, but not from behind its stop', () => {
		const at = (lead: number, leadV: number) => {
			const s = street([{ at: 45 }]);
			const y = new Yield(s.folk, straight);
			pass(s, 8, () => {
				y.begin(0, TRAM_BRAKES, 3, 8, 37, 0).behind(lead, leadV);
				y.pass(0, -18);
				return Infinity;
			});
			return s.now.late[0]!;
		};
		expect(at(90, 40)).toBeGreaterThan(1);
		expect(at(5, 0)).toBe(0);
		// It stops so far before a light or another one that its nose does not come to the crossing.
		expect(at(21, 0)).toBe(0);
	});
});

test('a bus and a car wait for people first, and are let through when nobody makes room', () => {
	for (const brakes of [BUS_BRAKES, CAR_BRAKES]) {
		// One after the other, so that the way is never free.
		const s = street(Array.from({ length: 50 }, (_, i) => ({ at: i * 2 })));
		const y = new Yield(s.folk, straight);
		let [at, v, shy, stood] = [20, 0, 0, 0];
		pass(s, 60, () => {
			y.begin(s.now.clock[0]! * STEP, brakes, v, 6, 6, shy).behind(90, 40);
			y.pass(0, -at);
			shy = y.shy(STEP);
			v = y.stop < 1 + v ? Math.max(v - 0.6, 0) : Math.min(v + 0.2, 6);
			if (v === 0) stood += STEP;
			at += v * STEP;
			return Infinity;
		});
		expect(stood).toBeGreaterThan(brakes.waits - 1);
		expect(stood).toBeLessThan(brakes.waits + 12);
		expect(at).toBeGreaterThan(60);
	}
});

test('goes before a car after a while, but never before a tram', () => {
	for (const [brakes, lets] of [
		[CAR_BRAKES, true],
		[BUS_BRAKES, true],
		[TRAM_BRAKES, false]
	] as const) {
		const s = street([{ at: 45 }]);
		// One after the other comes along, and each has the right of way: none of them has to stop.
		const y = new Yield(s.folk, straight);
		let [stopped, over] = [0, 0];
		pass(s, 90, (t) => {
			y.begin(t, brakes, 4, 8, 10, 30).behind(90, 40);
			y.pass(0, -26);
			if (y.stop < 20) stopped++;
			if (s.waiting.spot(0, 0) > OFF) over = Math.max(over, 1);
			return Infinity;
		});
		expect([brakes.half, over > 0, stopped > 0]).toEqual([brakes.half, lets, lets]);
	}
});

test('is let through by a car, but not by one that stands in their way itself', () => {
	const s = street([{ at: EDGE }]);
	// Two crossings behind one edge: the street and the people go side by side for some metres.
	Object.assign(s.rounds, { edge: [EDGE, EDGE], over: [5, 9] });
	Object.assign(s.rounds.on, { from: [0, 2], loop: [0, 0], p0: [38, 43], p1: [42, 47] });
	Object.assign(s.rounds.on, { l0: [ON, OFF], l1: [OFF, 58] });
	s.now.late[0] = 40;
	s.now.clock[0] = Math.round(40 / PACE / STEP);
	s.now.gait[0] = 0;
	s.waiting.look();
	const stop = (nose: number, waited: number) => {
		const y = new Yield(s.folk, straight);
		y.begin(0, CAR_BRAKES, 0, 6, 4.5, waited).behind(90, 40);
		y.pass(0, -nose);
		return y.stop;
	};
	expect(stop(36, 20)).toBeCloseTo(1.1, 5);
	expect(stop(42.5, 20)).toBe(Infinity);
	// After a minute it goes on in any case, or two would wait for each other for ever.
	expect(stop(36, 70)).toBe(Infinity);
});

test('is drawn where the traffic has them, without a jump and with their feet in step', () => {
	const count = 125;
	const at = Array.from({ length: count }, (_, i) => {
		const a = (i / count) * Math.PI * 2;
		return [Math.sin(a) * 15.9, 0, -Math.cos(a) * 15.9, a + Math.PI / 2];
	});
	const loop = { start: 0, count, step: 0.8, pace: PACE, place: 'old', name: '', gates: [] };
	const box = { minX: -16, minZ: -16, maxX: 16, maxZ: 16 };
	const person = someone(8, { loop: { ...loop, ...box }, start: 40 } as never);
	const people = new People([person], { at: at.flat(), loops: [person.loop!] } as Ways, () => 0);
	const s = street([{ at: 40 }]);
	const { late, gait, clock } = s.now;
	const behind: Behind = {
		...{ who: [[person]], late, gait, second: () => clock[0]! * STEP, step: STEP }
	};
	const waiters = new Waiters(people, { behind });
	const place = { x: 0, y: 0, z: 0, heading: 0 };
	let [x, z, most, still] = [Number.NaN, 0, 0, 0];
	pass(
		s,
		60,
		(t) => (t < 18 ? 10 - t : Infinity),
		(t) => {
			for (let f = 0; f < 6; f++) {
				waiters.update({ dt: STEP / 6 });
				people.whereIs(0, t + (f * STEP) / 6, place);
				const far = Math.hypot(place.x - x, place.z - z);
				most = Math.max(most, far || 0);
				if (far < 1e-3) still++;
				[x, z] = [place.x, place.z];
			}
		}
	);
	// A thirtieth of a second at the pace of somebody who hurries.
	expect(most).toBeLessThan((1.85 / 30) * 1.02);
	expect(still / 30).toBeGreaterThan(8);
	// Back on the plan, the row of the table is what it was.
	const plan = new People([person], { at: at.flat(), loops: [person.loop!] } as Ways, () => 0);
	expect([...people.rows]).toEqual([...plan.rows]);
});
