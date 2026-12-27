import { describe, expect, test } from 'bun:test';
import { ARMS, CUSHION, DOES, lifted } from '../engine/move/crew';
import { Party } from '../engine/move/crew/party';
import { AT_POLE, aboardPoses, palmAtPole, rise, STEP_UP } from '../engine/move/crew/poses';
import { BEGINS, CLEAR, clearAt, lookAround, newSlots } from '../engine/move/crew/beside';
import { Strays } from '../engine/move/crew/strays';
import { enters, leaves, longOf, newMove, type Point, type Way } from '../engine/move/crew/walks';
import { BUS_CABIN, TRAM_CABINS } from '../engine/move/cabins';
import {
	atPole,
	boardedAt,
	bodyOf,
	type Fellow,
	headingOf,
	MOST,
	standOf
} from '../engine/move/crew/who';
import { BESIDE, placed, placesIn, polesOf } from '../engine/move/fellows';
import type { Cabin, Pose, Ride, Rides } from '../engine/move/ride';
import { B, moved, solve } from '../engine/people/motion/bones';
import { CLIPS, ROWS, WIDTH } from '../engine/people/motion/clips';
import { STANCES } from '../engine/people/motion/stances';

type Some = Pick<Ride, 'id' | 'kind' | 'cabins'>;
const { head, power, middle, tail } = TRAM_CABINS;
const trams: Some[] = Array.from({ length: 12 }, (_, i) => ({
	...{ id: `tram ${i}`, kind: 'tram' as const, cabins: [head, power, middle, tail] }
}));
const buses: Some[] = Array.from({ length: 12 }, (_, i) => ({
	...{ id: `bus ${i}`, kind: 'bus' as const, cabins: [BUS_CABIN] }
}));
const all = [...trams, ...buses];
const cabins: [string, Cabin][] = [...Object.entries(TRAM_CABINS), ['bus', BUS_CABIN]];
const crowd = (ride: Some, leg: number) =>
	ride.cabins.flatMap((_, k) => placed(ride, k, leg).map((who) => ({ who, k })));
const those = (leg = 3) =>
	all.flatMap((ride) => crowd(ride, leg).flatMap(({ who, k }) => (who ? [{ ride, k, who }] : [])));

describe('the people in trams and buses', () => {
	test('there are many of them, and one window seat of every car stays free', () => {
		for (const ride of all)
			for (let leg = 0; leg < 12; leg++)
				ride.cabins.forEach((cabin, k) => {
					const list = placed(ride, k, leg);
					expect(list.length).toBeLessThanOrEqual(64);
					const seats = cabin.seats.flatMap(({ sit }, i) => (sit ? [i] : []));
					const left = seats.filter((i) => !list.some((f) => f?.seat === i));
					expect(left.length).toBeGreaterThan(0);
				});
		const each = those().length / (12 * 5);
		expect(each).toBeGreaterThan(5);
		expect(each).toBeLessThan(MOST);
	});

	test('whoever sits has the hips on the cushion of a seat of the table, and nobody shares it', () => {
		const seen: number[] = [];
		let held = 0;
		for (const { ride, k, who } of those()) {
			if (who.stands || who.drives) continue;
			if (who.lap !== undefined) {
				// A small child sits on somebody who holds it, just before them.
				const by = placed(ride, k, 3)[who.lap]!;
				expect(by.holds).toBe(true);
				expect(Math.hypot(by.left - who.left, by.ahead - who.ahead)).toBeLessThan(0.3);
				const lap = by.lift + 0.58 * bodyOf(by).scale;
				expect(Math.abs(who.lift + 0.45 * bodyOf(who).scale - lap)).toBeLessThan(0.03);
				held++;
				continue;
			}
			const { seats } = ride.cabins[k]!;
			const own = seats.filter(({ at: [x, , z], sit, single }) => {
				const side = Math.sign(x);
				const places = single ? [x] : [x, x - side * BESIDE];
				return (
					sit && Math.abs(who.ahead - z) < 0.06 && places.some((p) => Math.abs(p - who.left) < 0.01)
				);
			});
			expect(own.length).toBe(1);
			// Looking the way the seat does.
			expect(Math.cos(who.turn) > 0).toBe(!own[0]!.back);
			seen.push(who.person.seed);
		}
		expect(held).toBeGreaterThan(0);
		const hips = solve(STANCES.find((s) => s.name === 'sit')!.at(0))[B.hips]!;
		const under = moved(hips, [0.08, 0.87, 0.05]).y;
		expect(Math.abs(under - CUSHION)).toBeLessThan(0.04);
		// A child's feet hang; it does not sink into the seat.
		expect(0.45 * 0.7 + lifted(0.7, true)).toBeCloseTo(CUSHION, 1);
		expect(new Set(seen).size).toBe(seen.length);
	});
});

describe('how they stand and what they do', () => {
	test('nobody stands in a seat, in a wall or in somebody else', () => {
		for (const ride of all)
			ride.cabins.forEach((cabin, k) => {
				const list = placed(ride, k, 3).filter((f): f is Fellow => !!f && !f.drives);
				const { half, back, front } = cabin.floor;
				for (const f of list) {
					expect(Math.abs(f.left)).toBeLessThan(half - 0.15);
					expect(f.ahead).toBeGreaterThan(back + 0.1);
					expect(f.ahead).toBeLessThan(front - 0.1);
					if (!f.stands || f.does === DOES.dog) continue;
					for (const o of list)
						if (o !== f && o.does !== DOES.dog)
							expect(Math.hypot(o.left - f.left, o.ahead - f.ahead)).toBeGreaterThan(0.42);
				}
			});
	});

	test('a hand at a pole is at the pole', () => {
		let held = 0;
		for (const { ride, k, who } of those()) {
			const right = who.rightArm === ARMS.pole;
			if (!right && who.leftArm !== ARMS.pole) continue;
			held++;
			const { scale } = bodyOf(who);
			const palm = palmAtPole(right);
			const a = headingOf(who.turn);
			const x = who.left + (Math.cos(a) * palm.x - Math.sin(a) * palm.z) * scale;
			const z = who.ahead + (Math.sin(a) * palm.x + Math.cos(a) * palm.z) * scale;
			const near = Math.min(
				...polesOf(ride.cabins[k]!).map((p) => Math.hypot(p.left - x, p.ahead - z))
			);
			expect(near).toBeLessThan(0.03);
		}
		expect(held).toBeGreaterThan(20);
		expect(AT_POLE.upperR![2]).toBe(-AT_POLE.upperL![2]);
		expect(atPole({ left: 0, ahead: 0 }, 0, true)).not.toEqual({ left: 0, ahead: 0 });
	});

	test('they stay for some stops, and those who stay are the same persons', () => {
		let [same, off, on] = [0, 0, 0];
		for (const ride of all)
			for (let leg = 0; leg < 8; leg++) {
				const next = crowd(ride, leg + 1);
				crowd(ride, leg).forEach(({ who }, i) => {
					const then = next[i]!.who;
					if (who && then) {
						expect(then.person.seed).toBe(who.person.seed);
						expect(then.left).toBe(who.left);
						same++;
					} else if (who) off++;
					else if (then) on++;
				});
			}
		expect(off / (same + off)).toBeGreaterThan(0.08);
		expect(off / (same + off)).toBeLessThan(0.35);
		// A tram neither fills up nor runs empty along its line.
		expect(Math.abs(on - off) / same).toBeLessThan(0.06);
		expect(boardedAt(5, 0, 30)).toBe(-1);
	});

	test('they do many different things, and somebody drives', () => {
		const list = those();
		const some = (is: (f: Fellow) => boolean) => list.filter(({ who }) => is(who)).length;
		expect(some((f) => f.rightArm === ARMS.phone)).toBeGreaterThan(20);
		expect(some((f) => f.does === DOES.reads)).toBeGreaterThan(4);
		expect(some((f) => f.does === DOES.left || f.does === DOES.right)).toBeGreaterThan(20);
		expect(some((f) => f.person.kind === 'child')).toBeGreaterThan(2);
		expect(some((f) => f.does === DOES.dog)).toBeGreaterThan(1);
		expect(some((f) => f.drives)).toBe(all.length);
		for (const [name, cabin] of cabins) expect(placesIn(cabin).length, name).toBeLessThan(MOST + 4);
	});
});

describe('getting up, off and on', () => {
	const path: Point[] = [
		[0.8, 0.35, 2 + STEP_UP],
		[0, 0.35, 2 + STEP_UP],
		[0, 0.35, -1],
		[-0.7, 0.35, -1],
		[-1.2, 0.35, -1],
		[-1.6, 0.14, -1],
		[-2.2, 0.14, -1],
		[-2.5, 0.14, 5]
	];
	const way: Way = {
		...{ stand: { x: 0.8, y: 0.35, z: 2, heading: Math.PI }, sits: true, lift: 0.05, path },
		...{ waits: longOf(path.slice(0, 4)), outside: longOf(path.slice(0, 7)) },
		...{ scale: 1, beat: 0.37 }
	};

	test('the feet stay on the floor while somebody gets up', () => {
		const from = moved(solve(rise(0))[B.footR]!, [0.08, 0.05, -0.05]);
		for (let k = 0; k <= 20; k++) {
			const at = moved(solve(rise(k / 20))[B.footR]!, [0.08, 0.05, -0.05]);
			expect(Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z), `${k}`).toBeLessThan(0.06);
		}
	});

	test('nobody jumps and nobody runs, out of the door or in', () => {
		for (const go of [leaves, enters]) {
			const m = newMove();
			let [x, z, outside] = [NaN, NaN, Infinity];
			let done = Infinity;
			for (let t = 100; t < 160; t += 1 / 30) {
				go(way, 100, 118, t, m);
				if (!m.there) continue;
				const own = m.does === DOES.lower || (go === enters && m.does === -1);
				const far = Math.hypot(m.x - x, m.z - z);
				// Sitting down and getting up move the hips by the step between seat and feet.
				if (!Number.isNaN(x)) expect(far).toBeLessThan(own || m.does === DOES.walk ? 0.42 : 0.06);
				[x, z] = [m.x, m.z];
				if (go === leaves && m.x < -1.2) outside = Math.min(outside, t);
				if (go === enters && m.x > -1.2) outside = Math.min(outside, t);
				if (m.done) done = Math.min(done, t);
			}
			// Not before the doors are open.
			expect(outside).toBeGreaterThan(117.9);
			expect(outside).toBeLessThan(121);
			if (go === enters) expect(done).toBeLessThan(140);
		}
	});

	test('a dog lies low enough for the seat above it, and not in the floor', () => {
		const own = aboardPoses();
		const at = (bone: number, [x, y, z]: Point) => {
			const e = own.subarray((CLIPS[DOES.dog]!.row * WIDTH + bone * 3 + 1) * 4);
			return e[0]! * x + e[1]! * y + e[2]! * z + e[3]!;
		};
		expect(at(B.chest, [0, 0.59, -0.2])).toBeLessThan(0.32);
		expect(at(B.chest, [0, 0.33, -0.2])).toBeGreaterThan(0);
		for (const paw of [B.foreL, B.foreR, B.shinL, B.shinR])
			expect(Math.abs(at(paw, [0, 0.01, paw > B.thighL ? 0.27 : -0.25]) - 0.03)).toBeLessThan(0.04);
		const dogs = those().filter(({ who }) => who.does === DOES.dog);
		for (const { who } of dogs) expect(bodyOf(who).scale * 0.44).toBeLessThan(0.33);
	});

	test('the table of poses has the shape of the city’s own', () => {
		const own = aboardPoses();
		expect(own.length).toBe(WIDTH * ROWS * 4);
		expect(own.every(Number.isFinite)).toBe(true);
		expect(CLIPS[DOES.rise]!.name).toBe('walk1');
		expect(standOf({ left: 1, ahead: 2, turn: 0, lift: 0.1 } as Fellow, 0.3).y).toBe(0.4);
	});
});

describe('from the kerb and from a car beside', () => {
	/** Trams on parallel tracks four metres apart, the first one beside the eye. */
	const row: Ride[] = trams.slice(0, 5).map((ride, i) => ({
		...ride,
		id: `tram-${i}`,
		pose: (_: number, body: number, out: Pose) => {
			Object.assign(out, { x: 3 + i * 4, y: 0, z: -body * 9, fx: 0, fy: 0, fz: 1, lean: 0 });
			return true;
		},
		trip: () => {}
	}));
	const rides: Rides = {
		to: () => {},
		near: (_t, _x, _y, _z, _r, out) => {
			out.length = 0;
			return out.push(...row);
		}
	};

	test('the panes of the two nearest are clear, and of nobody else', () => {
		const slots = newSlots();
		lookAround(slots, [rides], 0, { x: 0, y: 1.6, z: 0 });
		expect(slots.map((s) => s.ride?.id).sort()).toEqual(['tram-0', 'tram-1']);
		// Crossing the street changes which two they are, but no vehicle changes its slot.
		const kept = slots.find((s) => s.ride?.id === 'tram-1')!;
		lookAround(slots, [rides], 1, { x: 9, y: 1.6, z: 0 });
		expect(slots).toContain(kept);
		expect(kept.ride?.id).toBe('tram-1');
		expect(slots.filter((s) => s.ride)).toHaveLength(2);
		lookAround(slots, [rides], 2, { x: -40, y: 1.6, z: 0 });
		expect(slots.every((s) => s.ride === null)).toBe(true);
	});

	test('the drawn room goes over into the real one bit by bit', () => {
		expect(clearAt(CLEAR)).toBe(1);
		expect(clearAt(BEGINS)).toBe(0);
		for (let far = 0; far < 20; far += 0.05)
			expect(Math.abs(clearAt(far) - clearAt(far + 0.05))).toBeLessThan(0.03);
	});
});

describe('on foot, through the car and out of it', () => {
	test('whoever walks through the car goes round those who stand', () => {
		for (const some of [...trams.slice(0, 5), ...buses.slice(0, 5)]) {
			const run = { leg: 3, goal: 0, speed: 0, doors: 0 };
			const ride: Ride = {
				...some,
				pose: (_, _k, out) => {
					Object.assign(out, { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, lean: 0 });
					return true;
				},
				trip: (_, out) => void Object.assign(out, run, { side: -1 })
			};
			const party = new Party(ride);
			party.to(49.9, null);
			run.doors = 1;
			for (let t = 50; t < 75; t += 0.1) {
				party.to(t, null);
				ride.cabins.forEach((cabin, body) => {
					const all = placesIn(cabin).map((_, i) => {
						const a = party.at(body, i, t);
						return a && { ...a, move: a.move && { ...a.move } };
					});
					const walks = all.flatMap((a) =>
						a?.move && a.who.person.kind === 'adult' ? [a.move] : []
					);
					for (const a of all) {
						if (!a || a.move || !a.who.stands || a.who.does === DOES.dog) continue;
						for (const { x, z } of walks)
							expect(Math.hypot(x - a.who.left, z - a.who.ahead)).toBeGreaterThan(0.4);
					}
				});
			}
		}
	});

	test('whoever got off stays in the street when the tram drives on', () => {
		const run = { z: 0, leg: 3, goal: 0, speed: 0, doors: 0 };
		const ride: Ride = {
			...trams[0]!,
			pose: (_, body, out) => {
				Object.assign(out, { x: 0, y: 0, z: run.z - body * 9, fx: 0, fy: 0, fz: 1, lean: 0 });
				return true;
			},
			trip: (_, out) => void Object.assign(out, run, { side: -1 })
		};
		const strays = new Strays();
		const party = new Party(ride, strays);
		let t = 50;
		party.to(t - 0.1, null);
		run.doors = 1;
		for (; t < 58; t += 1 / 30) party.to(t, null);
		Object.assign(run, { leg: 4, goal: 400, speed: 8, doors: 0 });
		const were = new Map<object, number>();
		for (; t < 64; t += 1 / 30) {
			run.z += 8 / 30;
			party.to(t, null);
			strays.to(t);
			for (const one of strays.list) {
				const at = strays.at(one, t)!;
				const z = strays.frame.z + at.z;
				expect(Math.abs(at.x)).toBeGreaterThan(1.1);
				expect(Math.abs(z - (were.get(one) ?? z))).toBeLessThan(0.05);
				were.set(one, z);
			}
		}
		expect(were.size).toBeGreaterThan(1);
	});
});
