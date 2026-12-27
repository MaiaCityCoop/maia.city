// Rides every ride of the fair the way a visitor does: walks to it from the street, waits until it
// stands, gets on, stays on for the whole ride and gets off on firm ground. While it goes, the eye
// never comes through a solid thing, and nobody weighs more than a real ride allows.
import { describe, expect, test } from 'bun:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { airFor } from '../engine/air';
import type { Town } from '../engine/guest/travel';
import { Trial } from '../engine/guest/trial';
import { newPose, outward } from '../engine/move/ride';
import { Space, STEP } from '../engine/move/space';
import { swing } from '../engine/move/wish';
import { DAY, sunAt } from '../engine/sun';
import { everybody } from '../engine/wiesn/crowd/places';
import { onField } from '../engine/wiesn/layout';
import { toField } from '../engine/wiesn/site';
import type { Clay } from '../engine/wiesn/look/clay';
import { headIn, poseOfMatrix } from '../engine/wiesn/ride/frame';
import { FairRides } from '../engine/wiesn/ride';
import { gapTo } from '../engine/wiesn/ride/cars';
import { LOOKS } from '../engine/wiesn/ride/look';
import { coasterLine, flumeLine } from '../engine/wiesn/ride/trains';
import { ghostLine } from '../engine/wiesn/ride/ghosts';
import { wiesnLand } from '../engine/wiesn/seam';
import { ground } from './read';

const land = wiesnLand(ground());
const fair = new FairRides(onField(land));
const space = new Space(land, []);
space.rooms.push(fair.indoors);
const air = airFor('autumn', 'clear', 17, sunAt(DAY.autumn, 17));
const town: Town = { ...{ space, air, offers: [fair], yards: [] } };
const all = fair.all.map((s) => [s.ride.name, s] as const);

/** What the real ones do, or the most a real one of that kind allows: metres, km/h, seconds, and
 * how many times their own weight people feel. */
const REAL: Record<string, { high: number; kmh: number; lasts: number; g: number; is: string }> = {
	wheel: { high: 50, kmh: 5.4, lasts: 420, g: 1.1, is: 'the big wheel of 1979: 50 m, 40 gondolas' },
	coaster: { high: 32.5, kmh: 90, lasts: 110, g: 5.2, is: 'five loops, 32.5 m, 90 km/h, 5.2 g' },
	drop: { high: 80, kmh: 98, lasts: 120, g: 4, is: 'towers of 50 to 80 m' },
	chains: { high: 14, kmh: 50, lasts: 180, g: 2, is: 'chain carousel of 1919' },
	boats: { high: 6, kmh: 30, lasts: 240, g: 2.5, is: 'swing boats for two' },
	slide: { high: 20, kmh: 30, lasts: 120, g: 2, is: 'wooden tower of 1906, a belt of 10.6 km/h' },
	cars: { high: 9, kmh: 13, lasts: 180, g: 3, is: 'cars on a steel floor, 11 to 13 km/h' },
	mouse: { high: 26, kmh: 70, lasts: 360, g: 3, is: 'the tall flume: 26 m' },
	disc: { high: 3, kmh: 25, lasts: 180, g: 1.5, is: 'the disc of 1910, 5 m across' },
	crinoline: { high: 9, kmh: 16, lasts: 240, g: 1.3, is: 'the crinoline of 1924, 16 m across' },
	ghosts: { high: 11, kmh: 12, lasts: 240, g: 2, is: 'the ghost train of 1931 on two floors' }
};

type At = { x: number; y: number; z: number };
const inCity = (into: Matrix4, [x, y, z]: readonly [number, number, number]): Vector3 =>
	new Vector3(x, y, z).applyMatrix4(into);

/** Whether one walks from place to place there on one's feet, and where one then stands. */
function walks(into: Matrix4, way: readonly (readonly [number, number, number])[]): At {
	const from = inCity(into, way[0]!);
	const at = { x: from.x, y: space.floor(from.x, from.y + 0.5, from.z), z: from.z };
	for (const [i, next] of way.entries()) {
		if (!i) continue;
		const to = inCity(into, next);
		const long = Math.hypot(to.x - at.x, to.z - at.z);
		const [dx, dz] = [(to.x - at.x) / long, (to.z - at.z) / long];
		for (let s = 0; s < long; s += 0.1) {
			at.x += dx * 0.1;
			at.z += dz * 0.1;
			const y = space.floor(at.x, at.y + STEP, at.z);
			if (Math.abs(y - at.y) > STEP) throw new Error(`a step of ${(y - at.y).toFixed(2)} at ${i}`);
			at.y = y;
			if (!space.free(at.x, at.y, at.z, 0.25, 1.7)) throw new Error(`something in the way at ${i}`);
		}
	}
	return at;
}

describe('every ride', () => {
	const table: string[] = [];
	for (const [name, { ride, into }] of all)
		test(`${name}: on, all the way round, and off on firm ground`, () => {
			const at = walks(into, ride.way);
			// Turned to the nearest of its doors, as one who waits there is.
			const middle = inCity(into, [0, at.y, 0]);
			const go = new Trial(town, 40, { ...at, yaw: Math.atan2(middle.x - at.x, at.z - middle.z) });
			const cycle = ride.numbers.lasts + 60;
			expect(go.until(() => go.t.say.does === 'board', cycle * 1.4)).toBe(true);
			go.press();
			expect(go.until(() => !!go.t.on && !go.t.on.climb, 6)).toBe(true);
			expect(go.t.on!.ride.kind).toBe(ride.kind);
			const began = go.time;
			go.dt = 1 / 20;
			let [fast, shut] = [0, false];
			const eye = go.t.m.cam;
			const last = new Vector3(eye.x, eye.y, eye.z);
			const done = () => {
				const v = last.distanceTo(eye as unknown as Vector3) / go.dt;
				last.set(eye.x, eye.y, eye.z);
				fast = Math.max(fast, v);
				shut ||= go.t.say.does !== 'leave';
				return shut && go.t.say.does === 'leave';
			};
			// Off after the first round: nobody has fallen out before, and the way out is open again.
			const over = go.until(done, cycle * 1.4);
			expect([name, go.t.on?.ride.kind, over]).toEqual([name, ride.kind, true]);
			const lasted = go.time - began;
			go.press();
			expect(go.until(() => !go.t.on, 8)).toBe(true);
			const { walker } = go.t.m;
			go.go(0.6);
			expect(Math.abs(space.floor(walker.x, walker.y + 0.3, walker.z) - walker.y)).toBeLessThan(
				0.06
			);
			expect(space.free(walker.x, walker.y, walker.z, 0.25, 1.7)).toBe(true);
			expect(go.seen.wrong).toEqual([]);
			const real = REAL[name]!;
			const { high, pace, felt } = ride.numbers;
			table.push(
				[
					ride.sign.padEnd(15),
					`${high.toFixed(1)} m (${real.high})`.padEnd(15),
					`${(pace * 3.6).toFixed(0)} km/h (${real.kmh})`.padEnd(15),
					`${lasted.toFixed(0)} s aboard (${real.lasts})`.padEnd(22),
					`${felt.toFixed(1)} g (${real.g})`.padEnd(13),
					real.is
				].join(' ')
			);
			if (table.length === all.length) console.log(`ours (real)\n${table.join('\n')}`);
			// The numbers it tells of itself are those the eye went through.
			expect(fast).toBeLessThan(pace * 1.35 + 0.8);
			expect(fast).toBeGreaterThan(pace * 0.55);
			expect(high).toBeLessThanOrEqual(real.high * 1.02);
			expect(pace * 3.6).toBeLessThanOrEqual(real.kmh * 1.05);
			expect(ride.numbers.lasts).toBeLessThanOrEqual(real.lasts);
		});
});

/** The eye of somebody in a seat at a second, in the ride's own metres. */
const eyeOf = (c: (typeof fair.all)[0]['ride']['carriers'][0], time: number, m: Matrix4) => {
	const { at, eye = 1.2 } = (c.other?.(time) ?? c.room).seats[0]!;
	return new Vector3(at[0], at[1] + eye, at[2]).applyMatrix4(c.at(time, m));
};

describe('from the seat', () => {
	const m = new Matrix4();
	for (const [name, { ride }] of all)
		test(`${name}: nobody weighs more than on a real one, and nothing jolts`, () => {
			const h = 1 / 30;
			const until = Math.min(ride.numbers.lasts * 1.5 + 60, 400);
			let [most, at] = [0, 0];
			for (const c of ride.carriers.slice(0, 3)) {
				let [a, b] = [eyeOf(c, -2 * h, m), eyeOf(c, -h, m)];
				for (let t = 0; t < until; t += h) {
					const now = eyeOf(c, t, m);
					const pull = now
						.clone()
						.add(a)
						.addScaledVector(b, -2)
						.divideScalar(h * h);
					pull.y += 9.81;
					// Sitting down and getting up are the guest's own doing.
					const rests = !!c.other;
					if (pull.length() > most && !rests) [most, at] = [pull.length(), t];
					[a, b] = [b, now];
				}
			}
			if (most / 9.81 > REAL[name]!.g) console.log(name, 'at', at.toFixed(2));
			expect(most / 9.81).toBeLessThan(REAL[name]!.g);
		});

	test('no seat spins faster than eyes can follow', () => {
		const [was, is] = [new Quaternion(), new Quaternion()];
		for (const [name, { ride }] of all) {
			const until = Math.min(ride.numbers.lasts * 1.5 + 60, 400);
			let most = 0;
			for (let t = 0; t < until; t += 1 / 30) {
				is.setFromRotationMatrix(ride.carriers[0]!.at(t, m));
				if (t) most = Math.max(most, is.angleTo(was) * 30);
				was.copy(is);
			}
			// Radians a second: 3.8 is the tight top of a loop, a jolt in a way was twenty.
			expect([name, most < 4.2]).toEqual([name, true]);
		}
	});

	test('people sit where a seat is, and nobody ever sits in a seat that is free', () => {
		const [one, two] = [new Matrix4(), new Matrix4()];
		for (const [name, { ride }] of all)
			for (const time of [3, 47.7, 131.3]) {
				const taken = ride.mates.map((q) =>
					new Vector3(...q.seat).applyMatrix4(q.body.at(time, one))
				);
				for (const c of ride.carriers) {
					const eye = eyeOf(c, time, two);
					const near = Math.min(...taken.map((p) => p.distanceTo(eye)));
					if (near < 0.55) throw new Error(`${name}: somebody ${near.toFixed(2)} from ${c.id}`);
				}
			}
	});
});

describe('cars and trains', () => {
	test('bumper cars touch, but none ever drives into another', () => {
		let least = 9;
		for (let t = 0; t < 148; t += 0.1)
			for (let k = 0; k < 11; k++) least = Math.min(least, gapTo(k, t));
		expect(least).toBeGreaterThan(-0.02);
		expect(least).toBeLessThan(0.12);
	});

	test('two trains never meet, and the rails keep a car’s width from themselves', () => {
		for (const line of [coasterLine(), flumeLine(), ghostLine()]) {
			const { rails, stands, trains } = line;
			const headway = (rails.lap + stands) / trains;
			expect(headway).toBeGreaterThan(stands + 1.5);
			const { spots, step } = rails;
			let least = 99;
			for (let i = 0; i < spots.length; i += 2)
				for (let k = i + Math.round(9 / step); k < spots.length; k += 2) {
					if (spots.length - k + i < 9 / step) continue;
					const over = Math.abs(spots[i]!.p.y - spots[k]!.p.y);
					const flat = Math.hypot(spots[i]!.p.x - spots[k]!.p.x, spots[i]!.p.z - spots[k]!.p.z);
					least = Math.min(least, over > 1.95 ? 99 : Math.max(flat, over * 0.9));
				}
			expect(least).toBeGreaterThan(1.45);
		}
	});
});

/** Every still triangle of a ride in cells of a metre, by the places along its edges. */
const solid = (name: string): Map<string, Vector3[]> => {
	const cells = new Map<string, Vector3[]>();
	const put = (c: Clay) => {
		const [a, b, d] = [new Vector3(), new Vector3(), new Vector3()];
		for (let i = 0; i < c.index.length; i += 3) {
			[a, b, d].forEach((v, k) => v.fromArray(c.p, c.index[i + k]! * 3));
			const n = Math.min(
				Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(d), b.distanceTo(d)) / 0.22),
				60
			);
			for (let u = 0; u <= n; u++)
				for (let v = 0; v <= n - u; v++) {
					const p = a
						.clone()
						.multiplyScalar((n - u - v) / n)
						.addScaledVector(b, u / n)
						.addScaledVector(d, v / n);
					const key = `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
					const list = cells.get(key);
					if (list) list.push(p);
					else cells.set(key, [p]);
				}
		}
	};
	const { ride } = fair.all.find((s) => s.ride.name === name)!;
	const yard = { kind: () => 0, put: () => 0, move() {}, see() {} } as never;
	for (const _ of LOOKS[name]!({ yard, still: put, move() {} }, ride) ?? []) void _;
	return cells;
};

describe('the eye', () => {
	for (const [name, { ride }] of all)
		test(`${name}: never comes closer than a hand to anything that stands`, () => {
			const cells = solid(name);
			const m = new Matrix4();
			let [least, when] = [9, 0];
			const spot = new Vector3();
			for (const c of ride.carriers.slice(0, 2))
				for (let t = 0; t < ride.numbers.lasts + 60; t += 0.06) {
					const eye = eyeOf(c, t, m);
					for (let k = 0; k < 27; k++) {
						const key = `${Math.floor(eye.x) + (k % 3) - 1},${Math.floor(eye.y) + (Math.floor(k / 3) % 3) - 1},${Math.floor(eye.z) + Math.floor(k / 9) - 1}`;
						for (const p of cells.get(key) ?? []) {
							const far = p.distanceTo(eye);
							if (far < least) {
								[least, when] = [far, t];
								spot.copy(p);
							}
						}
					}
				}
			if (least < 0.42) console.log(name, least.toFixed(2), 'at', when.toFixed(1), spot.toArray());
			expect(least).toBeGreaterThan(0.42);
		}, 30_000);

	test('stays fixed to the seat also on its head: the camera turns as the body does', () => {
		const m = new Matrix4();
		const pose = newPose();
		const out = { yaw: 0, pitch: 0, roll: 0 };
		const line = coasterLine();
		for (let s = 60; s < line.rails.long; s += 3.1) {
			poseOfMatrix(line.rails.place(s, m), pose);
			const back = outward(pose, 0.3, 1.1, 0.4, { x: 0, y: 0, z: 0 });
			const same = new Vector3(0.3, 1.1, 0.4).applyMatrix4(m);
			expect(same.distanceTo(back as unknown as Vector3)).toBeLessThan(1e-3);
			for (const [yaw, pitch] of [
				[0, 0],
				[0.7, 0.2],
				[-1.4, -0.5]
			] as const) {
				headIn(pose, yaw, pitch, out);
				// The same head, built up of plain turns.
				const head = new Matrix4()
					.makeRotationY(Math.PI - yaw)
					.multiply(new Matrix4().makeRotationX(pitch));
				const want = new Matrix4().extractRotation(m).multiply(head);
				const cam = new Matrix4()
					.makeRotationY(-out.yaw)
					.multiply(new Matrix4().makeRotationX(out.pitch))
					.multiply(new Matrix4().makeRotationZ(-out.roll));
				for (let k = 0; k < 11; k++)
					expect(Math.abs(want.elements[k]! - cam.elements[k]!)).toBeLessThan(2e-3);
			}
		}
	});
});

describe('those before a ride', () => {
	const { people, ways } = everybody(land);
	const still = people.filter((p) => !p.loop && !p.seated).map((p) => toField(p.x, p.z));
	test('whoever comes off has room, and is unsteady after the fast ones only', () => {
		const loops = ways.loops.filter((l) => l.name.startsWith('off '));
		expect(loops).toHaveLength(all.length - 1);
		for (const l of loops) {
			let [near, turns] = [9, 0];
			for (let i = l.start; i < l.start + l.count; i++) {
				const [a, b] = toField(ways.at[i * 4]!, ways.at[i * 4 + 2]!);
				for (const [c, d] of still) near = Math.min(near, Math.hypot(a - c, b - d));
				// How much the way out differs from a straight one, in its first eight metres.
				if (i > l.start + 1 && i < l.start + 20)
					turns += Math.abs(swing(ways.at[i * 4 - 1]!, ways.at[i * 4 + 3]!));
			}
			expect(near).toBeGreaterThan(0.8);
			if (l.name === 'off disc') expect(turns).toBeGreaterThan(3);
			if (l.name === 'off cars') expect(turns).toBeLessThan(1.6);
		}
	});
	test('the lane to every entrance is free', () => {
		for (const [name, { ride, into }] of all) {
			if (name === 'wheel') continue;
			const [a, b] = [0, 1].map((k) => inCity(into, ride.way[k]!)) as [Vector3, Vector3];
			for (const t of [0, 0.5, 1]) {
				const [x, z] = toField(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
				const near = Math.min(...still.map(([c, d]) => Math.hypot(c - x, d - z)));
				expect([name, near > 0.55]).toEqual([name, true]);
			}
		}
	});
});
