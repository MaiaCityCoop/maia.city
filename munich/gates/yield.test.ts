// Whoever drives waits for whoever walks: cars, bicycles, buses and trams stop before a crossing on
// which somebody will be while they pass, the lamps that are shown are the ones they obey, and the
// walker is seen by trams and buses too. The streets still have to flow with all that waiting.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { crossingsOf } from '../engine/traffic/folk/crossings';
import { BUS_BRAKES, CAR_BRAKES, TRAM_BRAKES, Yield } from '../engine/traffic/folk/yield';
import type { Folk } from '../engine/traffic/folk';
import type { Paths, Spot } from '../engine/traffic/network/paths';
import { BUSES, CARS, TRAMS } from '../engine/traffic/sim/state';
import { World } from '../engine/traffic/sim/world';
import { unfit } from '../engine/traffic/network/around';
import { GREEN } from '../engine/traffic/network/signals';
import { Space } from '../engine/move/space';
import { aspect } from '../engine/people/signals';
import { driven, plan, town } from './solid/town';

setDefaultTimeout(200000);

/** A straight way of 100 m to the east with one crossing on it, used between two seconds. */
const straight = {
	length: [100],
	at(_path: number, s: number, out: Spot) {
		return Object.assign(out, { x: s, y: 0, z: 0, dx: 1, dz: 0 });
	}
} as unknown as Paths;
const crossing = (p0: number, p1: number, from: number, to: number) =>
	({
		on: { from: [0, 1], p0: [p0], p1: [p1] },
		first: (_path: number, s: number) => (s < p1 ? 0 : 1),
		busy: (_k: number, a: number, b: number) => a < to && b > from
	}) as unknown as Folk;

test('a car stops before a crossing somebody is on, and drives over one that is free by then', () => {
	const drive = (folk: Folk, now: number) => {
		const y = new Yield(folk, straight);
		y.begin(now, CAR_BRAKES, 10, 10, 4.5, 0).behind(70, 60);
		y.pass(0, 0);
		return y.stop;
	};
	// It would be there after two seconds.
	expect(drive(crossing(20, 22, 0, 5), 0)).toBeCloseTo(19.1, 5);
	expect(drive(crossing(20, 22, 4, 9), 0)).toBe(Infinity);
	expect(drive(crossing(20, 22, 0, 1), 0)).toBe(Infinity);
	// Whoever is on the crossing already leaves it.
	const y = new Yield(crossing(0, 2, 0, 5), straight);
	y.begin(0, CAR_BRAKES, 0, 10, 4.5, 0).behind(70, 60);
	y.pass(0, -1);
	expect(y.stop).toBe(Infinity);
});

test('no lane leads over the island where people wait for the tram', () => {
	const bad = unfit([], () => false, [{ x: 50, z: 0 }]);
	const lane = (z: number) => bad(Array.from({ length: 101 }, (_, x) => [x, z]));
	// Eastwards the right hand is south: a post on the left stands between the lane and the track.
	expect(lane(1.8)).toBe(true);
	expect(lane(3)).toBe(false);
	// One at the kerb on the right is passed closely, but never run over.
	expect(lane(-1.8)).toBe(false);
	expect(lane(-0.8)).toBe(true);
});

test('nobody drives onto a crossing they cannot leave because of a queue', () => {
	const y = new Yield(crossing(6, 8, 12, 15), straight);
	y.begin(0, CAR_BRAKES, 3, 10, 4.5, 0).behind(9, 0);
	y.pass(0, 0);
	expect(y.stop).toBeCloseTo(5.1, 5);
});

test('a tram and a bus brake for the walker on their way, but not for one at the kerb', () => {
	for (const brakes of [BUS_BRAKES, TRAM_BRAKES]) {
		const y = new Yield(null, straight);
		const stop = (x: number, z: number, fz: number, v: number) => {
			y.walker = { x, z, fx: 0, fz, v, half: 0.4, wide: 0.4 };
			y.begin(0, brakes, 8, 10, 12, 0).behind(70, 60);
			y.pass(0, -50);
			return y.stop;
		};
		expect(stop(70, 0, 1, 0)).toBeGreaterThan(14);
		expect(stop(70, 0, 1, 0)).toBeLessThan(19);
		expect(stop(70, 2.2, 1, 0)).toBe(Infinity);
		// About to step into the road.
		expect(stop(70, 2.2, -1, 1.4)).toBeLessThan(20);
		// Behind the nose nobody is in the way.
		expect(stop(40, 0, 1, 0)).toBe(Infinity);
	}
});

test('whoever stands before a moving bumper is put aside and never run through', () => {
	const space = new Space(() => 0, [], undefined, []);
	const car = { x: 0, y: 0, z: 0, fx: 0, fz: 1, half: 2.2, wide: 0.9, tall: 1.5, drives: true };
	space.boxes[0] = car;
	for (const x of [0, 0.3, -0.7]) {
		const at = { x, y: 0, z: 4 };
		car.z = 0;
		let far = 0;
		for (let t = 0; t < 120; t++) {
			car.z += 10 / 60;
			space.crowded = 1;
			const [bx, bz] = [at.x, at.z];
			expect(space.push(at, 0.3, 1.8)).toBe(true);
			// Never inside, and never thrown: a frame moves nobody by more than the car itself moved.
			expect(space.free(at.x, at.y, at.z, 0.29, 1.8)).toBe(true);
			expect(Math.hypot(at.x - bx, at.z - bz)).toBeLessThan(0.25);
			far = Math.max(far, at.z);
		}
		// It drives past instead of pushing somebody down the street.
		expect(far).toBeLessThan(6.5);
		expect(car.z).toBeGreaterThan(at.z + 5);
	}
	// A parked car only stands there.
	car.drives = false;
	car.z = 0;
	const at = { x: 0.2, y: 0, z: 2.4 };
	space.crowded = 1;
	space.push(at, 0.3, 1.8);
	expect(at.x).toBe(0.2);
});

let world: World;
beforeAll(() => {
	world = driven();
});

test('cars obey the lamps that are shown', () => {
	const { net, signals } = plan();
	let [seen, same] = [0, 0];
	for (const l of net.lanes) {
		if (signals.turnOf[l.id]! < 0) continue;
		const [a, b] = [l.line.at(-2)!, l.line.at(-1)!];
		const far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const own = town().signals.find(
			(s) =>
				Math.hypot(s.x - b[0], s.z - b[1]) < 14 &&
				(s.dx * (b[0] - a[0]) + s.dz * (b[1] - a[1])) / far > 0.9
		);
		if (!own) continue;
		seen++;
		// Nobody may drive while the lamp of their street shows red.
		const wrong = Array.from({ length: 80 }, (_, t) => t).filter(
			(t) => signals.ofLane(l.id, t) === GREEN && aspect(own, t).startsWith('red')
		);
		if (!wrong.length) same++;
	}
	console.log(`${same} of ${seen} lanes with a lamp that is drawn obey it at every second`);
	expect(seen).toBeGreaterThan(50);
	expect(same / seen).toBeGreaterThan(0.95);
});

test('with people on the crossings the streets still flow', () => {
	const bare = new World(plan());
	const flow = (w: World, hour: number) => {
		w.to(0, hour);
		const at = [Float32Array.from(w.now.run), Float32Array.from(w.now.tramV)];
		const shy = { car: 0, bus: 0, tram: 0 };
		let trams = 0;
		for (let t = 1; t <= 180; t++) {
			w.to(t, hour);
			for (let k = 0; k < TRAMS; k++) trams += w.now.tramRoute[k] === -1 ? 0 : w.now.tramV[k]!;
			for (let i = 0; i < CARS + BUSES; i++)
				if (w.now.path[i] !== -1 && w.now.shy[i]! > 60) shy[i < CARS ? 'car' : 'bus']++;
			for (let k = 0; k < TRAMS; k++) if (w.now.tramShy[k]! > 60) shy.tram++;
		}
		const way = (from: number, to: number) => {
			let sum = 0;
			for (let i = from; i < to; i++)
				if (w.now.path[i] !== -1) sum += Math.max(w.now.run[i]! - at[0]![i]!, 0);
			return Math.round(sum);
		};
		return { cars: way(0, CARS), buses: way(CARS, CARS + BUSES), trams: Math.round(trams), shy };
	};
	for (const hour of [8, 13, 18]) {
		const [empty, full] = [flow(bare, hour), flow(world, hour)];
		console.log(hour, 'h without people', JSON.stringify(empty), 'with', JSON.stringify(full));
		expect(full.cars).toBeGreaterThan(empty.cars * 0.6);
		expect(full.buses).toBeGreaterThan(empty.buses * 0.6);
		expect(full.trams).toBeGreaterThan(empty.trams * 0.6);
	}
});

test('the same second shows the same traffic, whatever was shown before', () => {
	const again = new World(plan(), (world.people as unknown as { folk: Folk }).folk);
	world.to(30, 8);
	world.to(100, 18);
	again.to(100, 18);
	expect([...world.now.s]).toEqual([...again.now.s]);
	expect([...world.now.tramS]).toEqual([...again.now.tramS]);
});

test('the crossings are found once and in order', () => {
	const on = crossingsOf(plan(), town().ways);
	console.log(`${on.p0.length} crossings on ${on.from.length - 1} ways`);
	for (let p = 0; p + 1 < on.from.length; p++)
		for (let k = on.from[p]! + 1; k < on.from[p + 1]!; k++)
			expect(on.p0[k]!).toBeGreaterThanOrEqual(on.p0[k - 1]!);
});
