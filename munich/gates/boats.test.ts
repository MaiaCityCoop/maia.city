// The boats of the Kleinhesseloher See: hulls that would float, a boat that goes, turns and drifts
// as one does, and a lake full of people who never row into each other or into the bank.
import { describe, expect, test } from 'bun:test';
import { ISLANDS, LEVEL, toBank } from '../engine/lake/place';
import { BERTHS } from '../engine/play/boats/lake/berths';
import { BODY_FLOATS, broader, newSitting, settle } from '../engine/play/boats/crew/body';
import { Fleet, howMany } from '../engine/play/boats/lake/fleet';
import { floatMatrix, newFloat, onBoat } from '../engine/play/boats/lake/float';
import { lieAt } from '../engine/play/boats/lake/moored';
import {
	displaced,
	DRAFT,
	halfWidth,
	keelAt,
	sheerAt,
	skinAt,
	STERN
} from '../engine/play/boats/model/lines';
import { oar } from '../engine/play/boats/model/oar';
import { pedalboat } from '../engine/play/boats/model/pedalboat';
import { lid, rowboat } from '../engine/play/boats/model/rowboat';
import { Boating } from '../engine/play/boats/ride/boating';
import { launch, openWater, step, type Craft } from '../engine/play/boats/ride/physics';
import { newWish, type Wish } from '../engine/move/wish';
import { B, JOINT } from '../engine/people/motion/bones';
import { Matrix4 } from 'three';

const still = { x: 0, z: 0 };
function go(craft: Craft, wish: Partial<Wish>, seconds: number, wind = still): Craft {
	const all = { ...newWish(), ...wish };
	for (let t = 0; t < seconds; t += 1 / 60) step(craft, all, 1 / 60, t, openWater, wind);
	return craft;
}

describe('hulls', () => {
	test('a rowing boat carries its own weight and two or three people', () => {
		expect(DRAFT).toBeLessThan(0.25);
		// 130 kg of boat and 75 kg for everyone aboard.
		expect(displaced() * 1000).toBeGreaterThan(130 + 75);
		expect(displaced(0.05) * 1000).toBeGreaterThan(130 + 3 * 75);
		for (let u = 0; u <= 1; u += 0.1) expect(sheerAt(u) - keelAt(u)).toBeGreaterThan(0.45);
		expect(skinAt(0.44, 1)[0] * 2).toBeCloseTo(1.44, 1);
	});
	test('models are closed, turned outwards and within their number of corners', () => {
		for (const [shape, most] of [
			[rowboat(true), 9000],
			[rowboat(false), 1200],
			[pedalboat(true), 9000],
			[pedalboat(false), 1400],
			[oar(true), 900]
		] as const) {
			expect(shape.triangles).toBeLessThan(most);
			let volume = 0;
			for (const { c } of shape.faces) {
				const [a, b, d] = c.map((k) => k.p) as [number, number, number][];
				volume +=
					a[0] * (b[1] * d[2] - b[2] * d[1]) -
					a[1] * (b[0] * d[2] - b[2] * d[0]) +
					a[2] * (b[0] * d[1] - b[1] * d[0]);
			}
			expect(volume).toBeGreaterThan(0);
			for (const name of ['position', 'normal', 'part'])
				for (const v of shape.build().attributes[name]!.array) if (!Number.isFinite(v)) throw name;
		}
	}, 60000);
	test('the sheet that keeps the lake out of a boat stays within its planks', () => {
		for (const [x, y, z] of lid()) {
			// The stern leans, so the last hand's breadth is not asked.
			if (z < STERN + 0.1) continue;
			expect(Math.abs(x)).toBeLessThanOrEqual(Math.max(halfWidth(z, y), 0.001));
		}
	});
	test("a boat's own frame: ahead, left and up", () => {
		const m = floatMatrix({ ...newFloat(), yaw: Math.PI / 2, y: 0.1 }, new Matrix4());
		const p: [number, number, number] = [0, 0, 0];
		expect(onBoat(m, 0, 0, 2, p)[0]).toBeCloseTo(2);
		expect(onBoat(m, 1, 0, 0, p)[2]).toBeCloseTo(-1);
		expect(onBoat(m, 0, 1, 0, p)[1]).toBeCloseTo(LEVEL + 1.1);
	});
});

describe('rowing', () => {
	test('both oars bring the boat to a walking pace, and it glides on', () => {
		const craft = go(launch('row', 0, 0, 0), { ahead: 1 }, 25);
		expect(craft.v).toBeGreaterThan(0.8);
		expect(craft.v).toBeLessThan(1.7);
		expect(craft.z).toBeLessThan(-14);
		expect(Math.abs(craft.x)).toBeLessThan(0.5);
		const pace = craft.v;
		go(craft, {}, 4);
		expect(craft.v).toBeGreaterThan(pace * 0.25);
		go(craft, {}, 40);
		expect(craft.v).toBeLessThan(0.12);
	});
	test('one oar turns it away from its own side; the other way with the other', () => {
		const right = go(launch('row', 0, 0, 0), { side: 1 }, 6);
		const left = go(launch('row', 0, 0, 0), { side: -1 }, 6);
		expect(right.yaw).toBeGreaterThan(0.4);
		expect(left.yaw).toBeCloseTo(-right.yaw, 2);
	});
	test('pushing backs the boat, held blades stop it', () => {
		expect(go(launch('row', 0, 0, 0), { ahead: -1 }, 10).v).toBeLessThan(-0.3);
		const glide = go(launch('row', 0, 0, 0), { ahead: 1 }, 15);
		const brake = structuredClone(glide);
		go(glide, {}, 3);
		go(brake, { hold: true }, 3);
		expect(brake.v).toBeLessThan(glide.v * 0.6);
	});
	test('blades dip in the drive and come out for the way back', () => {
		const craft = launch('row', 0, 0, 0);
		const seen = { in: 0, out: 0 };
		for (let i = 0; i < 1200; i++) {
			const before = craft.oars[0]!.sweep;
			step(craft, { ...newWish(), ahead: 1 }, 1 / 60, i / 60, openWater, still);
			const moved = craft.oars[0]!.sweep - before;
			if (moved < -0.005 && craft.oars[0]!.dip > 0.8) seen.in++;
			if (moved > 0.012 && craft.oars[0]!.dip < 0.2) seen.out++;
			expect(Math.abs(craft.oars[0]!.sweep - craft.oars[1]!.sweep)).toBeLessThan(0.02);
		}
		expect(seen.in).toBeGreaterThan(200);
		expect(seen.out).toBeGreaterThan(200);
	});
	test('the wind carries a resting boat along slowly', () => {
		const craft = go(launch('row', 0, 0, 0), {}, 60, { x: 4, z: 0 });
		expect(craft.x).toBeGreaterThan(3);
		expect(craft.x).toBeLessThan(30);
	});
	test('it rocks when somebody moves, and comes to rest', () => {
		const craft = launch('row', 0, 0, 0);
		craft.rollRate = 0.4;
		let most = 0;
		for (let i = 0; i < 90; i++) {
			go(craft, {}, 1 / 60);
			most = Math.max(most, Math.abs(craft.roll));
		}
		expect(most).toBeGreaterThan(0.04);
		expect(most).toBeLessThan(0.2);
		go(craft, {}, 15);
		expect(Math.abs(craft.roll)).toBeLessThan(0.02);
	});
});

describe('pedalling', () => {
	test('the wheel drives it slower than oars would, the tiller steers', () => {
		const craft = go(launch('pedal', 0, 0, 0), { ahead: 1 }, 20);
		expect(craft.v).toBeGreaterThan(0.6);
		expect(craft.v).toBeLessThan(1.2);
		expect(go(launch('pedal', 0, 0, 0), { ahead: 1, side: 1 }, 10).yaw).toBeGreaterThan(0.7);
		expect(go(launch('pedal', 0, 0, 0), { ahead: 1, side: -1 }, 10).yaw).toBeLessThan(-0.7);
	});
});

describe('the lake', () => {
	test('every boat has its own berth in the water', () => {
		expect(BERTHS.length).toBeGreaterThan(20);
		const f = newFloat();
		BERTHS.forEach((b, i) => {
			expect(toBank(b.x, b.z)).toBeLessThan(-0.7);
			for (const c of BERTHS.slice(i + 1))
				expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(1.6);
			for (let t = 0; t < 60; t += 0.5) {
				lieAt(b, i, t, 8, f);
				expect(Math.hypot(f.x - b.x, f.z - b.z)).toBeLessThan(0.35);
				expect(Math.abs(f.roll)).toBeLessThan(0.12);
			}
		});
	});
	test('moored boats knock against each other and never lie in one another', () => {
		const [a, b] = [newFloat(), newFloat()];
		let least = 9;
		for (let t = 0; t < 120; t += 0.1)
			for (let i = 0; i < 5; i++) {
				lieAt(BERTHS[i]!, i, t, 4, a);
				lieAt(BERTHS[i + 1]!, i + 1, t, 4, b);
				const air = Math.abs((b.x - a.x) * Math.cos(a.yaw) + (b.z - a.z) * Math.sin(a.yaw)) - 1.51;
				least = Math.min(least, air);
				expect(Math.abs(a.roll)).toBeLessThan(0.09);
			}
		expect(least).toBeGreaterThan(-0.12);
		expect(least).toBeLessThan(0.06);
	});
	test('a berth that somebody else looks after is not ours to take', () => {
		const ride = new Boating();
		const [x, , z] = BERTHS[1]!.ties[0]!;
		const first = ride.nearest(x, z)!.berth;
		let asked = 0;
		ride.others = { mine: (i) => i === first, add: () => void asked++ };
		expect(ride.nearest(x, z)?.berth).not.toBe(first);
		ride.board(10, 0);
		ride.step(newWish(), 1 / 60, 0, { x: 0, z: 0 });
		expect(asked).toBe(1);
	});
	test('twelve to thirty boats by weather and hour, none at night or in the frost', () => {
		expect(howMany('summer', 'clear', 15)).toBe(30);
		expect(howMany('summer', 'clear', 19.5)).toBeGreaterThanOrEqual(12);
		expect(howMany('spring', 'cloudy', 13)).toBeGreaterThanOrEqual(12);
		expect(howMany('summer', 'clear', 2)).toBe(0);
		expect(howMany('winter', 'clear', 14)).toBe(0);
		expect(howMany('summer', 'storm', 15)).toBe(0);
	});
	test('they keep clear of bank, islands and each other, and the round closes', () => {
		const fleet = new Fleet();
		const [a, b] = [newFloat(), newFloat()];
		for (let t = 0; t < fleet.period; t += 2.5)
			for (let i = 0; i < fleet.count; i++) {
				fleet.at(i, t, a);
				expect(toBank(a.x, a.z)).toBeLessThan(-1.1);
				for (let k = i + 1; k < fleet.count; k++) {
					fleet.at(k, t, b);
					expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.9);
				}
			}
		for (let i = 0; i < fleet.count; i++) {
			fleet.at(i, 0.01, a);
			fleet.at(i, fleet.period - 0.01, b);
			expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.1);
			expect(Math.cos(a.yaw - b.yaw)).toBeGreaterThan(0.99);
		}
		expect(ISLANDS.length).toBe(3);
	}, 60000);
});

describe('a ride', () => {
	test('step in at the pier, row off, bump softly, step out at the pier again', () => {
		const ride = new Boating();
		const berth = BERTHS.find((b) => b.kind === 'row')!;
		expect(ride.nearest(berth.ties[0]![0], berth.ties[0]![2])).not.toBeNull();
		ride.board(BERTHS.indexOf(berth), 0);
		expect(ride.landing()).not.toBeNull();
		const wish = { ...newWish(), ahead: 1 };
		for (let i = 0; i < 60 * 40; i++) ride.step(wish, 1 / 60, i / 60, still);
		const { craft } = ride;
		expect(Math.hypot(craft!.x - berth.x, craft!.z - berth.z)).toBeGreaterThan(12);
		expect(toBank(craft!.x, craft!.z)).toBeLessThan(-0.5);
		expect(ride.landing()).toBeNull();
		// Rowing on for minutes meets banks and other boats, and never goes ashore or gets stuck deep.
		let bumps = 0;
		for (let i = 0; i < 60 * 120; i++) {
			ride.step(wish, 1 / 60, 40 + i / 60, still);
			if (craft!.bump > 0.15) bumps++;
			if (i % 60 === 0) expect(toBank(craft!.x, craft!.z)).toBeLessThan(-0.4);
			expect(Math.abs(craft!.roll)).toBeLessThan(0.29);
		}
		expect(bumps).toBeGreaterThan(0);
	}, 20000);
	test('step out where the bank is low, and the boat is home again', () => {
		const ride = new Boating();
		const berth = BERTHS.findIndex((b) => b.kind === 'pedal');
		ride.board(berth, 0);
		const spot = ride.leave()!;
		expect(toBank(spot.x, spot.z)).toBeGreaterThan(0.2);
		expect(ride.craft).toBeNull();
		expect(ride.berth).toBe(-1);
	});
	test('blades leave rings where they came out, and drops beside the way', () => {
		const ride = new Boating();
		ride.board(1, 0);
		const wish = { ...newWish(), ahead: 1 };
		for (let i = 0; i < 60 * 10; i++) ride.step(wish, 1 / 60, i / 60, still);
		const { list } = ride.marks;
		const c = ride.craft!;
		const ages: number[] = [];
		for (let i = 0; i < list.length; i += 5) {
			const age = 10 - list[i + 2]!;
			if (age > 9) continue;
			ages.push(age);
			// Not under the hull, and no further off than an oar and the way since then.
			const far = Math.hypot(list[i]! - c.x, list[i + 1]! - c.z);
			expect(far).toBeLessThan(3.2 + age * 1.6);
			if (age < 0.3) expect(far).toBeGreaterThan(1);
		}
		expect(ages.length).toBeGreaterThan(12);
	});
	test('the same wishes make the same ride', () => {
		const run = () => {
			const ride = new Boating();
			ride.board(2, 0);
			const wish = newWish();
			for (let i = 0; i < 1500; i++) {
				wish.ahead = i % 700 < 500 ? 1 : 0;
				wish.side = i % 400 < 90 ? 1 : 0;
				ride.step(wish, 1 / 60, i / 60, { x: 2, z: 1 });
			}
			return [ride.craft!.x, ride.craft!.z, ride.craft!.yaw];
		};
		expect(run()).toEqual(run());
	});
});

test('fists close around what they hold, whoever holds it', () => {
	const bones = new Float32Array(BODY_FLOATS);
	for (const [scale, girth, shoulders] of [
		[1, 1, 0],
		[1.06, 1.16, 0.128],
		[0.9, 0.93, -0.096]
	] as const) {
		const body = Object.assign(newSitting(), { scale, girth, shoulders, y: 0.4, z: 0 });
		body.feet[0] = [-0.12, 0, -0.6];
		body.feet[1] = [0.12, 0, -0.6];
		for (const i of [0, 1] as const)
			Object.assign(body.hands[i], { x: i ? 0.2 : -0.2, y: 0.72, z: -0.36, ux: i ? 1 : -1 });
		settle(body, bones, 0);
		for (const i of [0, 1] as const) {
			const side = i ? 1 : -1;
			// The middle of the bar in the hanging hand, moved out as far as broad people's arms are.
			const bar = [side * (JOINT.handR[0]! - 0.03 + broader(body)), JOINT.handR[1]! - 0.088, 0, 1];
			const at = [0, 1, 2].map((r) =>
				bar.reduce((sum, v, k) => sum + v * bones[(i ? B.handR : B.handL) * 12 + r * 4 + k]!, 0)
			);
			const { x, y, z } = body.hands[i];
			expect(Math.hypot(at[0]! - x, at[1]! - y, at[2]! - z)).toBeLessThan(0.002);
		}
	}
});
