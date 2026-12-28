// A tram takes somebody from one end of the city to the other without a break: it is drawn around
// them all the way, its doors open at its stops, and the cars at the kerb come so far ahead and go
// so far behind that nobody sees it happen.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Kit } from '../engine/parts';
import { lighten } from '../engine/render/carry';
import { Lifts } from '../engine/guest/lifts';
import { newPose, newTrip, type Ride } from '../engine/move/ride';
import { Space } from '../engine/move/space';
import { TRAMS } from '../engine/traffic/sim/state';
import { paperPage } from '../film/weight/paper';
import { HOME, mapOf, opened, sees, type Streets, streetsOf, tramAt } from './stream-moving/town';

const back = paperPage();
lighten(true, 'pocket');
let kit: Pick<Kit, 'baked' | 'height' | 'walls'>;
let streets: Streets;
beforeAll(async () => {
	kit = await mapOf();
	streets = streetsOf(kit, opened(HOME));
}, 100_000);
afterAll(() => {
	streets.dispose();
	lighten(false);
	back();
});
/** Early in the morning: at midday trams wait for minutes until everybody has crossed the street. */
const HOUR = 6;
/** When one gets on, and for how long it is looked ahead which tram gets farthest, in seconds. */
const [BEGIN, AHEAD] = [1200, 1800];
const out: Ride[] = [];

/** The tram that gets farthest from where it is, as the crow flies: some are caught at Sendlinger Tor. */
function farthest(): { tram: number; metres: number } {
	const { world } = streets.road;
	const where = (t: number) => {
		const { now, plan } = world;
		const on = now.tramRoute[t]! >= 0 && now.tramS[t]! >= 0;
		const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
		return on ? plan.paths.at(plan.rails + now.tramRoute[t]!, now.tramS[t]!, spot) : undefined;
	};
	world.to(BEGIN, HOUR);
	const trams = Array.from({ length: TRAMS }, (_, t) => t);
	const from = trams.map((t) => ({ run: world.now.tramRun[t]!, spot: where(t), over: false }));
	let best = { tram: -1, metres: 0 };
	for (let time = BEGIN; time < BEGIN + AHEAD; time += 10) {
		world.to(time, HOUR);
		for (const [t, own] of from.entries()) {
			own.over ||= world.now.tramRun[t] !== own.run;
			const at = own.over ? undefined : where(t);
			if (!at || !own.spot) continue;
			const metres = Math.hypot(at.x - own.spot.x, at.z - own.spot.z);
			if (metres > best.metres) best = { tram: t, metres };
		}
	}
	world.to(BEGIN, HOUR);
	return best;
}

test('whoever sits in a tram rides through the whole city in it', () => {
	const { world, parked } = streets.road;
	const { tram, metres } = farthest();
	expect(metres).toBeGreaterThan(5000);
	let time = BEGIN;
	const { ids } = streets.drawn;
	const had = new Uint8Array(parked.length);
	const [pose, trip] = [newPose(), newTrip()];
	const [from, stops] = [{ x: 0, z: 0 }, new Set<string>()];
	const seen = { nearest: Number.POSITIVE_INFINITY, far: 0, frames: 0 };
	const run = world.now.tramRun[tram]!;
	const sections = world.trams.sections[tram]!;
	for (; seen.frames < AHEAD * 2; seen.frames++, time += 0.5) {
		world.to(time, HOUR);
		if (world.now.tramRun[tram] !== run) break;
		put(tram, time, 0);
		const eye = [pose.x, pose.z] as const;
		if (!seen.frames) [from.x, from.z] = eye;
		streets.update(sees(eye, kit.height, { time, hour: HOUR, above: 2.6, yaw: seen.frames }));
		seen.far = Math.max(seen.far, Math.hypot(eye[0] - from.x, eye[1] - from.z));
		for (let k = 0; k < sections; k++) {
			put(tram, time, k);
			expect([seen.frames, k, tramAt(streets, pose.x, pose.z)]).toEqual([seen.frames, k, true]);
		}
		if (trip.doors > 0.9) stops.add(trip.stop);
		// Whoever gets a body while one rides past gets it far ahead.
		for (let i = 0; i < parked.length; i++) {
			if (ids[i]! >= 0 && !had[i] && seen.frames > 20)
				seen.nearest = Math.min(
					seen.nearest,
					Math.hypot(parked[i]!.x - eye[0], parked[i]!.z - eye[1])
				);
			had[i] = ids[i]! >= 0 ? 1 : 0;
		}
	}
	console.log('a ride', { ...seen, metres, stops: stops.size, minutes: seen.frames / 120 });
	expect(seen.far).toBeGreaterThan(5000);
	expect(stops.size).toBeGreaterThan(8);
	expect(seen.nearest).toBeGreaterThan(850);

	function put(t: number, second: number, k: number): void {
		const ride = found(t, second);
		expect(ride.pose(second, k, pose)).toBe(true);
		ride.trip(second, trip);
	}
}, 100_000);

const known = new Map<number, Ride>();
function found(t: number, second: number): Ride {
	const own = known.get(t);
	if (own) return own;
	const { now, plan } = streets.road.world;
	const spot = plan.paths.at(plan.rails + now.tramRoute[t]!, now.tramS[t]!, {
		...{ x: 0, y: 0, z: 0, dx: 0, dz: 0 }
	});
	const many = streets.street.near(second, spot.x, 0, spot.z, 40, out);
	const ride = out.slice(0, many).find(({ id }) => id === `tram-${t}`)!;
	expect(ride?.id).toBe(`tram-${t}`);
	known.set(t, ride);
	return ride;
}

test('what the traffic will do is forgotten once it is past, and known anew for the next hand', () => {
	const { world, parked } = streets.road;
	const lifts = new Lifts(world, parked, { space: new Space(kit.height, [], undefined, []) });
	const { ahead } = lifts;
	const goes = (from: number, seconds: number) => {
		for (let time = from; time <= from + seconds; time += 0.1) lifts.to(time, HOUR);
	};
	// In the middle of the square, where nothing drives that could stop.
	const at = { x: 0, y: 0, z: 0 };
	const holds = (time: number) =>
		lifts.wave(at, { ...at, yaw: 0, pitch: 0, roll: 0, fov: 60 }, time);
	goes(BEGIN, 1);
	expect(ahead.bytes).toBe(0);
	holds(BEGIN + 1);
	goes(BEGIN + 1, 20);
	expect(ahead.bytes).toBeGreaterThan(20e6);
	const known = ahead.last;
	lifts.rest();
	goes(BEGIN + 21, 20);
	// For whoever changes their mind it need not be worked out a second time.
	expect(ahead.last).toBe(known);
	goes(BEGIN + 41, 110);
	expect([lifts.all.length, ahead.bytes]).toEqual([0, 0]);
	holds(BEGIN + 151);
	goes(BEGIN + 151, 20);
	expect(ahead.seconds(BEGIN + 171)).toBeGreaterThan(100);
}, 100_000);
