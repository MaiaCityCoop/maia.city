// Trials through every way of moving at once: a wild journey, and one honest tram ride.
import { type Mover, newMover, scroll, stand, step, type Town } from '../mover';
import { headingOf, inward, newPose, newTrip, outward, type Ride, type Rides } from '../ride';
import { newWish, type Wish } from '../wish';
import { dice, wild } from './judge';

/** Drives a mover with wild inputs, the one key and the wheel, and hands every camera on. */
export function journey(town: Town, seed: number, n: number, see: (m: Mover) => void): void {
	const roll = dice(seed);
	const m = newMover({ x: 10, z: 30, zoom: 0.5, yaw: 0.4, tilt: 0 });
	const wish = newWish();
	for (let i = 0; i < n; i++) {
		wild(roll, i, wish);
		wish.act = i % 200 === 199;
		if (i % 170 === 0) scroll(m, roll() - 0.55, town);
		if (i % 400 === 150) m.aim = 0;
		if (i % 400 === 395 && m.way === 'foot') m.walker.pitch = 0.6;
		step(m, wish, 1 / 30, i / 30, town);
		see(m);
	}
}

/**
 * Runs a mover on and watches its eye. It gives back the worst jump so far: a step unlike the one
 * before it, against 10 cm and a twentieth of the height, because higher up it shows less.
 */
export function steady(m: Mover, town: Town) {
	const wish = newWish();
	const [last, way] = [
		[0, 0, 0],
		[0, 0, 0]
	];
	let [time, most] = [0, 0];
	return (seconds: number, change: Partial<Wish> = {}): number => {
		Object.assign(wish, newWish(), change);
		for (let i = 0; i < seconds * 60; i++) {
			const { x, y, z } = step(m, wish, 1 / 60, (time += 1 / 60), town);
			wish.act = false;
			const went = [x - last[0]!, y - last[1]!, z - last[2]!];
			const jolt = Math.hypot(went[0]! - way[0]!, went[1]! - way[1]!, went[2]! - way[2]!);
			const above = Math.max(y - town.space.height(x, z), 0);
			if (time > 0.1) most = Math.max(most, jolt / (0.1 + above * 0.05));
			[way[0], way[1], way[2]] = went;
			[last[0], last[1], last[2]] = [x, y, z];
		}
		return most;
	};
}

type Place = { x: number; y: number; z: number };

/** Scrolls out on a platform: seconds until the eye is over the roofs, and its worst jump. */
export function climbOut(town: Town, at: Place) {
	const { space } = town;
	const m = newMover({ x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 });
	const spot = { ...at };
	for (
		let r = 0;
		!(space.free(spot.x, at.y, spot.z, 0.3, 1.8) && space.under(spot.x, at.y, spot.z));
		r++
	) {
		spot.x = at.x + Math.cos(r) * r * 0.05;
		spot.z = at.z + Math.sin(r) * r * 0.05;
	}
	stand(m, spot.x, at.y, spot.z, 0);
	const run = steady(m, town);
	run(2);
	scroll(m, 0.3, town);
	let [seconds, jump] = [0, 0];
	while (m.view.zoom < 0.29 && seconds < 30) {
		jump = run(0.25);
		seconds += 0.25;
	}
	return { seconds, jump, above: m.cam.y - space.height(m.cam.x, m.cam.z) };
}

/**
 * Stands before the first open door found around a place within some minutes.
 * Returns that second, or -1.
 */
export function atDoor(
	m: Mover,
	{ space }: Town,
	rides: Rides,
	place: Place,
	from: number,
	reach: number
): number {
	const list: Ride[] = [];
	const trip = newTrip();
	const pose = newPose();
	const at = { x: 0, y: 0, z: 0 };
	for (let time = from; time < from + 400; time += 0.25) {
		rides.to(time, 12);
		const n = rides.near(time, place.x, place.y, place.z, reach, list);
		for (const ride of list.slice(0, n)) {
			ride.trip(time, trip);
			if (trip.doors < 0.9 || trip.speed > 0) continue;
			const body = ride.cabins.length >> 1;
			const door = ride.cabins[body]!.doors.find((d) => !trip.side || d.side === trip.side)!;
			ride.pose(time, body, pose);
			outward(pose, door.at[0] + door.side * 0.9, door.at[1], door.at[2], at);
			const y = space.floor(at.x, at.y, at.z);
			stand(m, at.x, y, at.z, headingOf(pose) + (door.side * Math.PI) / 2);
			return time;
		}
	}
	return -1;
}

/**
 * Gets on the first tram or train that opens its doors, sits down, rides to the next stop and
 * gets off. Tells what was seen on the way: hints, and metres from the seat to the eye.
 */
export function rideAlong(town: Town, rides: Rides, place: Place, from: number, reach: number) {
	const m = newMover({ x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 });
	const wish = newWish();
	let time = atDoor(m, town, rides, place, from, reach);
	const go = (seconds: number, act = false) => {
		wish.act = act;
		for (let i = 0; i < seconds * 30; i++) {
			step(m, wish, 1 / 30, (time += 1 / 30), town);
			wish.act = false;
		}
	};
	go(0.1);
	const first = { ...m.hint };
	go(0.1, true);
	const on = m.way;
	go(2, true);
	const { ride, body, seat } = m.rider!;
	const taken = ride.cabins[body]!.seats[seat]!;
	const [pose, inner] = [newPose(), { x: 0, y: 0, z: 0 }];
	const start = { x: m.cam.x, z: m.cam.z };
	const got = time;
	let [off, far] = [0, 0];
	while (time < got + 600 && m.hint.does !== 'leave') {
		go(0.1);
		ride.pose(time, body, pose);
		inward(pose, m.cam.x, m.cam.y, m.cam.z, inner);
		const [left, up, ahead] = taken.at;
		off = Math.max(off, Math.hypot(inner.x - left, inner.y - up - 1.2, inner.z - ahead));
		// Some lines turn at the edge of the city and come back to the stop they left.
		far = Math.max(far, Math.hypot(m.cam.x - start.x, m.cam.z - start.z));
	}
	const last = { ...m.hint };
	go(1, true);
	return { mover: m, first, on, sits: taken.sit, off, far, last };
}

/** Platforms of the five stations on the ring: Marienplatz, Odeonsplatz, Karlsplatz (Stachus),
 * Sendlinger Tor and Isartor, by U-Bahn and by S-Bahn. */
export const PLATFORMS = [
	[-21, -21.9, -60],
	[-67, -10.8, 11],
	[181, -15.8, -664],
	[-646, -24.9, -306],
	[-749, -14.4, -236],
	[-644, -10.5, 432],
	[571, -18.9, 365]
] as const;
