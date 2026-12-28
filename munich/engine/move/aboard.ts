// Riding along: a place inside a tram, a bus or a train that itself moves. One stands or sits by a
// window, walks through to the next car, and gets off where the doors are open. All places here
// are in the frame of the body one is in, so a window never slips against the eye behind it.
import {
	type Cabin,
	type Door,
	headingOf,
	inward,
	newPose,
	newTrip,
	outward,
	type Ride,
	type Seat
} from './ride';
import { fellows } from './seated';
import type { Space } from './space';
import { type Cam, clamp, share, type Wish } from './wish';
import { EYE, GIRTH, TALL } from './walk';

/** From the floor to the eyes of somebody who sits. */
const SITTING = 1.2;
/** Metres from the sill to where one stands in the street. */
const OUTSIDE = 0.62;
/** Metres one gives way for every metre a second squared of push. */
export const GIVE = { seated: 0.006, standing: 0.022 } as const;
/** Eyes and shoulders stay this far from the walls. */
const MARGIN = 0.32;

export type Rider = {
	ride: Ride;
	/** Which of its bodies. */
	body: number;
	/** The feet: metres to the left and ahead of the body's middle. */
	left: number;
	ahead: number;
	/** The seat taken, or -1. */
	seat: number;
	/** Height of the eyes over the floor. */
	tall: number;
	/** Looking: clockwise from ahead, and up. */
	yaw: number;
	pitch: number;
	/** Metres a second inside. */
	goLeft: number;
	goAhead: number;
	/** The last place and speed of the body in the city, which tell how it pushes. */
	x: number;
	z: number;
	vx: number;
	vz: number;
	/** How far the body gives way to that push, in metres. */
	swayLeft: number;
	swayAhead: number;
	known: boolean;
	/** Just got on: the doors have not shut since. */
	fresh: boolean;
};

const pose = newPose();
const spot = { x: 0, y: 0, z: 0 };
const inner = { x: 0, y: 0, z: 0 };
export const trip = newTrip();

/** Whether a door lets people through at this second. */
export function open(ride: Ride, door: Door, time: number): boolean {
	ride.trip(time, trip);
	return trip.doors > 0.6 && trip.speed < 0.1 && (trip.side === 0 || trip.side === door.side);
}

/** The nearest open door within `reach` of somebody in the street. */
export type Way = { ride: Ride | null; body: number; door: number; far: number; into: number };
export function doorNear(
	rides: readonly Ride[],
	count: number,
	time: number,
	at: { x: number; y: number; z: number },
	reach: number,
	out: Way
): Way {
	out.ride = null;
	out.far = reach;
	for (let i = 0; i < count; i++) {
		const ride = rides[i]!;
		for (let b = 0; b < ride.cabins.length; b++) {
			const cabin = ride.cabins[b]!;
			if (!ride.pose(time, b, pose)) continue;
			if (Math.hypot(pose.x - at.x, pose.z - at.z) > cabin.length / 2 + reach) continue;
			inward(pose, at.x, at.y, at.z, inner);
			for (let k = 0; k < cabin.doors.length; k++) {
				const door = cabin.doors[k]!;
				const beside = (inner.x - door.at[0]) * door.side;
				const along = Math.max(Math.abs(inner.z - door.at[2]) - door.wide / 2, 0);
				const far = Math.hypot(beside, along);
				if (beside < -0.4 || far >= out.far || Math.abs(inner.y - door.at[1]) > 1.2) continue;
				if (!open(ride, door, time)) continue;
				out.ride = ride;
				out.body = b;
				out.door = k;
				out.far = far;
				// How squarely one stands before it: 1 in the opening, 0 beside it.
				out.into = along > 0 ? 0 : 1;
			}
		}
	}
	return out;
}

/** Steps in and stands behind the door, looking the way one did. */
export function board(ride: Ride, body: number, door: number, yaw: number, time: number): Rider {
	const cabin = ride.cabins[body]!;
	const { at, side } = cabin.doors[door]!;
	ride.pose(time, body, pose);
	return {
		ride,
		body,
		left: side * Math.max(cabin.floor.half - 0.55, 0),
		ahead: at[2],
		seat: -1,
		tall: EYE,
		yaw: yaw - headingOf(pose),
		pitch: 0,
		goLeft: 0,
		goAhead: 0,
		x: pose.x,
		z: pose.z,
		vx: 0,
		vz: 0,
		swayLeft: 0,
		swayAhead: 0,
		known: false,
		fresh: true
	};
}

/** The free seat by a window nearest to where one stands, or -1. */
export function seatNear(r: Rider): number {
	const { seats } = r.ride.cabins[r.body]!;
	let [best, far] = [-1, Infinity];
	for (let i = 0; i < seats.length; i++) {
		const { at, sit } = seats[i]!;
		if (!sit || fellows().taken(r.ride, r.body, i)) continue;
		const d = Math.hypot(at[0] - r.left, at[2] - r.ahead);
		if (d < far) [best, far] = [i, d];
	}
	return best;
}

export function sit(r: Rider, seat: number): void {
	const place = r.ride.cabins[r.body]!.seats[seat];
	if (!place) return;
	r.seat = seat;
	r.goLeft = r.goAhead = 0;
	r.yaw = -place.face;
	r.pitch = -0.04;
}

/** Walks on through the gangway into the next body when one goes past the end of this one. */
function through(r: Rider, cabin: Cabin): void {
	const { front, back } = cabin.floor;
	const [ahead, behind] = [r.ride.cabins[r.body - 1], r.ride.cabins[r.body + 1]];
	if (r.ahead > front && cabin.open.front && ahead) {
		r.ahead = ahead.floor.back + (r.ahead - front);
		r.body--;
		r.known = false;
	} else if (r.ahead < back && cabin.open.back && behind) {
		r.ahead = behind.floor.front + (r.ahead - back);
		r.body++;
		r.known = false;
	}
}

/** The push of the ride: people lean against it, half a second late. */
function sway(r: Rider, dt: number): void {
	if (dt <= 0) return;
	const [vx, vz] = [(pose.x - r.x) / dt, (pose.z - r.z) / dt];
	const [ax, az] = r.known ? [(vx - r.vx) / dt, (vz - r.vz) / dt] : [0, 0];
	r.x = pose.x;
	r.z = pose.z;
	r.vx = vx;
	r.vz = vz;
	r.known = true;
	const give = r.seat >= 0 ? GIVE.seated : GIVE.standing;
	const ahead = clamp(ax * pose.fx + az * pose.fz, -2.5, 2.5);
	const left = clamp(ax * pose.fz - az * pose.fx, -2.5, 2.5);
	r.swayAhead += (-ahead * give - r.swayAhead) * share(dt, 0.45);
	r.swayLeft += (-left * give - r.swayLeft) * share(dt, 0.45);
}

/** One step inside. False when the thing is gone from the city, and its rider must be let out. */
export function rideOn(r: Rider, wish: Wish, dt: number, time: number): boolean {
	r.yaw += wish.turn + wish.spin * dt * 1.5;
	r.pitch = clamp(r.pitch + wish.tilt, -1.2, 1.2);
	const cabin = r.ride.cabins[r.body]!;
	const going = Math.hypot(wish.ahead, wish.side);
	if (going > 0.3) r.seat = -1;
	const place: Seat | undefined = cabin.seats[r.seat];
	if (place) {
		r.left += (place.at[0] - r.left) * share(dt, 0.28);
		r.ahead += (place.at[2] - r.ahead) * share(dt, 0.28);
	} else {
		const [sin, cos] = [Math.sin(r.yaw), Math.cos(r.yaw)];
		const k = going > 1 ? 1.25 / going : 1.25;
		// Clockwise from ahead means towards the right, which is less left.
		const ahead = (cos * wish.ahead - sin * wish.side) * k;
		const left = -(sin * wish.ahead + cos * wish.side) * k;
		r.goAhead += (ahead - r.goAhead) * share(dt, 0.18);
		r.goLeft += (left - r.goLeft) * share(dt, 0.18);
		r.ahead += r.goAhead * dt;
		const half = cabin.floor.half - MARGIN;
		r.left += r.goLeft * dt;
		fellows().makeWay(r);
		r.left = clamp(r.left, -half, half);
		through(r, cabin);
		const now = r.ride.cabins[r.body]!;
		const { front, back } = now.floor;
		r.ahead = clamp(
			r.ahead,
			now.open.back && r.body < r.ride.cabins.length - 1
				? back - 1
				: back + (now.floor.bench ?? MARGIN),
			now.open.front && r.body > 0 ? front + 1 : front - MARGIN
		);
	}
	const tall = place?.sit ? SITTING : EYE;
	r.tall += (tall - r.tall) * share(dt, 0.25);
	if (!r.ride.pose(time, r.body, pose)) return false;
	r.ride.trip(time, trip);
	if (trip.doors < 0.1) r.fresh = false;
	sway(r, dt);
	return true;
}

export function riderCam(r: Rider, time: number, out: Cam, calm = 1): Cam {
	const { floor } = r.ride.cabins[r.body]!;
	r.ride.pose(time, r.body, pose);
	const [left, ahead] = [r.left + r.swayLeft * calm, r.ahead + r.swayAhead * calm];
	outward(pose, left, floor.up + r.tall, ahead, out);
	// The head goes with the floor: up a slope and tipped with the rails in a curve.
	const [slope, lean] = [Math.asin(clamp(pose.fy, -0.5, 0.5)), pose.lean ?? 0];
	const [sin, cos] = [Math.sin(r.yaw), Math.cos(r.yaw)];
	out.yaw = headingOf(pose) + r.yaw;
	out.pitch = r.pitch + slope * cos + lean * sin;
	out.roll = slope * sin - lean * cos;
	out.fov = 62;
	return out;
}

/** The nearest door that is open now, or -1. */
export function wayOut(r: Rider, time: number): number {
	const { doors } = r.ride.cabins[r.body]!;
	let [best, far] = [-1, Infinity];
	for (let i = 0; i < doors.length; i++) {
		const door = doors[i]!;
		const d = Math.hypot(door.at[0] - r.left, door.at[2] - r.ahead);
		if (d < far && open(r.ride, door, time)) [best, far] = [i, d];
	}
	return best;
}

/** The open door somebody walks into from inside, or -1. */
export function walksOut(r: Rider, time: number): number {
	const i = r.seat === -1 ? wayOut(r, time) : -1;
	if (i === -1) return -1;
	const { at, wide, side } = r.ride.cabins[r.body]!.doors[i]!;
	const before = Math.abs(r.ahead - at[2]) < wide / 2 && side * (at[0] - r.left) < 0.75;
	return before && side * r.goLeft > 0.4 ? i : -1;
}

/** Metres out from the sill and along the vehicle where a foot may come down, best first. */
const LANDINGS = [0, 0.4, 0.8, 1.4, 2.2, 3].flatMap((out) =>
	[0, 0.5, -0.5, 1.2, -1.2, 2.2, -2.2].map((along) => [out, along] as const)
);

/** Where one stands after stepping out of a door, or null when everything is in the way. */
export function stepOut(r: Rider, door: number, time: number, space: Space) {
	const { at, side } = r.ride.cabins[r.body]!.doors[door]!;
	r.ride.pose(time, r.body, pose);
	for (const [out, along] of LANDINGS) {
		outward(pose, at[0] + side * (OUTSIDE + out), at[1], at[2] + along, spot);
		const y = space.floor(spot.x, spot.y, spot.z);
		if (Math.abs(y - spot.y) > 1 || !space.free(spot.x, y, spot.z, GIRTH, TALL)) continue;
		return { x: spot.x, y, z: spot.z, yaw: headingOf(pose) + r.yaw };
	}
	return null;
}
