// Being inside: standing, holding on, sitting, walking through to the next car, and giving way to
// every brake and curve like somebody with a weight. It knows no vehicle by name: what it needs is
// a pose, a floor and places (offer.ts).
import { headingOf, inward, newPose, newTrip, outward } from '../move/ride';
import { wayAt } from '../move/room/aisle';
import { EYE } from '../move/walk';
import { type Cam, clamp, share, swing, type Wish } from '../move/wish';
import { headIn } from '../wiesn/ride/frame';
import { type Climb, climb, type Head, headAt, newHead } from './climb';
import { rows } from './oars';
import { type Offer, type Place, type Room, seated, type Way } from './offer';

/** From the floor to the eyes of somebody who sits on a bench. */
const SITTING = 1.2;
/** Eyes and shoulders stay this far from walls and ceiling. */
const MARGIN = 0.3;
/** Eyes stay this far from the seats along the aisle, and one steps out between them at this pace. */
const ELBOW = 0.24;
const SIDLE = 1.6;
/** Metres from which a hand reaches a pole. */
const GRIP = 0.7;
/** The step somebody who has just got in makes to such a pole, metres. */
const SHUFFLE = 0.4;
/** A comfortable walk inside, m/s. */
const PACE = 1.2;
/** How far a body gives way to each m/s²: sitting, holding on, standing free. */
const GIVES = { sits: 0.007, holds: 0.02, stands: 0.05 } as const;
/** How quickly one gets from standing to sitting, 1/s. */
const EASY = 5;
/** How quickly it swings back, 1/s, and how much of the swing is lost. */
const STIFF = 6.5;
const DAMP = 0.62;
/** Seconds one takes to turn to the seat one lets oneself down on, and how far a head turns there. */
const TURNS = 1.6;
const NECK = 2;

export type Passenger = {
	ride: Offer;
	/** Which of its bodies, and the place taken there, or -1. */
	body: number;
	seat: number;
	/** The feet: metres to the left and ahead of the body's middle. */
	left: number;
	ahead: number;
	/** Height of the eyes over the floor. */
	tall: number;
	rises: number;
	/** Looking: clockwise from ahead, and up. */
	yaw: number;
	pitch: number;
	goLeft: number;
	goAhead: number;
	/** The body's last place and speed in the city, and how it pushes now: m/s². */
	x: number;
	z: number;
	vx: number;
	vz: number;
	pushLeft: number;
	pushAhead: number;
	/** How far somebody gives way to that push, and how fast that changes. */
	swayLeft: number;
	swayAhead: number;
	rockLeft: number;
	rockAhead: number;
	known: boolean;
	/** Just got on: the doors have not shut since. */
	fresh: boolean;
	holds: boolean;
	/** The door one climbs through now, and how. */
	climb: Climb | null;
	door: number;
	/** Seconds in which one still turns to where the seat looks. */
	turns: number;
	/** How fast a boat one rows comes round, radians a second to the right. */
	swings: number;
	/** Seconds aboard. */
	age: number;
};

const pose = newPose();
const spot = { x: 0, y: 0, z: 0 };
export const trip = newTrip();
const head = newHead();
const inside = newHead();
const outside = newHead();

export const roomOf = (p: Passenger): Room => p.ride.cabins[p.body]!;
export const placeOf = (p: Passenger): Place | undefined => roomOf(p).seats[p.seat];

/** Whether a door lets somebody through at this second. */
export function open(ride: Offer, body: number, door: number, time: number): boolean {
	if (ride.open) return ride.open(time, body, door);
	ride.trip(time, trip);
	const { side } = ride.cabins[body]!.doors[door]!;
	return trip.doors > 0.95 && trip.speed < 0.05 && (trip.side === 0 || trip.side === side);
}

const eyeOf = (place: Place | undefined): number => place?.eye ?? (place?.sit ? SITTING : EYE);

/** Whoever stays standing behind a door stops where a hand reaches a pole beside it, if that is no
 * more than a short step further. */
function besidePole({ seats }: Room, left: number, ahead: number): number {
	let by = SHUFFLE;
	for (const { at, holds } of seats) {
		if (!holds) continue;
		const [aside, off] = [at[0] - left, at[2] - ahead];
		const arm = Math.sqrt(Math.max((GRIP - 0.05) ** 2 - aside * aside, 0));
		const more = Math.max(Math.abs(off) - arm, 0) * Math.sign(off);
		if (Math.abs(more) < Math.abs(by)) by = more;
	}
	return by === SHUFFLE ? ahead : ahead + by;
}

/** Where the head of somebody is once they are inside. */
function arrived(room: Room, door: Way, yaw: number, out: Head): Head {
	const to = door.to === undefined ? undefined : room.seats[door.to];
	const half = Math.max(room.floor.half - 0.55, 0);
	out.left = to ? to.at[0] : clamp(door.at[0], -half, half);
	// A door may lie beyond the end of the floor, beside the driver.
	const { back, front } = room.floor;
	out.ahead = to
		? to.at[2]
		: clamp(besidePole(room, out.left, door.at[2]), back + MARGIN, front - MARGIN);
	out.up = (to ? to.at[1] : room.floor.up) + eyeOf(to);
	out.yaw = to ? -to.face : yaw;
	out.pitch = to ? -0.05 : 0;
	return out;
}

/** Puts a foot on the sill. `from` is the eye as it is now, so nothing jumps. */
export function board(ride: Offer, body: number, door: number, from: Cam, time: number): Passenger {
	const room = ride.cabins[body]!;
	const way = room.doors[door]!;
	ride.pose(time, body, pose);
	inward(pose, from.x, from.y, from.z, spot);
	Object.assign(outside, { left: spot.x, up: spot.y, ahead: spot.z });
	outside.yaw = swing(headingOf(pose), from.yaw);
	outside.pitch = from.pitch;
	arrived(room, way, outside.yaw, inside);
	const p: Passenger = {
		...{ ride, body, door, seat: way.to ?? -1, left: inside.left, ahead: inside.ahead },
		...{ tall: eyeOf(room.seats[way.to ?? -1]), yaw: inside.yaw, pitch: inside.pitch },
		...{
			rises: 0,
			goLeft: 0,
			goAhead: 0,
			x: pose.x,
			z: pose.z,
			vx: 0,
			vz: 0,
			pushLeft: 0,
			pushAhead: 0
		},
		...{ swayLeft: 0, swayAhead: 0, rockLeft: 0, rockAhead: 0, known: false, fresh: true },
		...{
			holds: false,
			age: 0,
			turns: 0,
			swings: 0,
			climb: climb(way, outside, inside, way.takes ?? 1.1, false)
		}
	};
	ride.tell?.('climbs', time);
	return p;
}

/** The way out begins: from the head as it is now to the eyes of whoever stands at `foot`. */
export function alight(
	p: Passenger,
	door: number,
	foot: { x: number; y: number; z: number },
	time: number
): void {
	const way = roomOf(p).doors[door]!;
	p.ride.pose(time, p.body, pose);
	headOf(p, inside);
	inward(pose, foot.x, foot.y + EYE, foot.z, spot);
	Object.assign(outside, { left: spot.x, up: spot.y, ahead: spot.z, pitch: 0 });
	// One steps out looking where one goes, not back into the seat.
	const out = Math.atan2(-(spot.x - inside.left), spot.z - inside.ahead);
	outside.yaw = inside.yaw + clamp(swing(inside.yaw, out), -1.9, 1.9);
	p.climb = climb(way, outside, inside, way.takes ?? 1.1, true);
	p.door = door;
	p.ride.tell?.('climbs', time);
}

/** The head of somebody who is not climbing, the sway left out. */
function headOf(p: Passenger, out: Head): Head {
	const place = placeOf(p);
	out.left = p.left;
	out.ahead = p.ahead;
	out.up = (place?.at[1] ?? roomOf(p).floor.up) + p.tall;
	out.yaw = p.yaw;
	out.pitch = p.pitch;
	return out;
}

/** The free place nearest to somebody that `may` be taken, or -1. */
export function placeNear(p: Passenger, may: (place: Place, i: number) => boolean): number {
	const { seats } = roomOf(p);
	let [best, far] = [-1, Infinity];
	for (let i = 0; i < seats.length; i++) {
		const { at } = seats[i]!;
		const d = Math.hypot(at[0] - p.left, at[2] - p.ahead);
		if (i !== p.seat && may(seats[i]!, i) && d < far) [best, far] = [i, d];
	}
	return best;
}

export function take(p: Passenger, seat: number): void {
	const place = roomOf(p).seats[seat];
	if (!place) return;
	p.seat = seat;
	p.yaw = p.yaw % (Math.PI * 2);
	p.turns = place.sit ? TURNS : 0;
}

/**
 * Walks on through the gangway into the next body when one goes past the end of this one. The two
 * may stand at an angle in a curve: one stays where one is in the city, and only counts anew.
 */
function through(p: Passenger, room: Room, time: number): void {
	const { front, back } = room.floor;
	const by =
		p.ahead > front && p.goAhead > 0 && room.open.front
			? -1
			: p.ahead < back && p.goAhead < 0 && room.open.back
				? 1
				: 0;
	if (!by || !p.ride.cabins[p.body + by]) return;
	p.ride.pose(time, p.body, pose);
	outward(pose, p.left, 0, p.ahead, spot);
	const was = headingOf(pose);
	if (!p.ride.pose(time, p.body + by, pose)) return;
	inward(pose, spot.x, spot.y, spot.z, spot);
	p.left = spot.x;
	p.ahead = spot.z;
	p.yaw += swing(headingOf(pose), was);
	p.body += by;
	p.known = false;
}

/** How the ride pushes, and how a body on soft knees or with a hand on a pole gives way to it. */
function sway(p: Passenger, dt: number): void {
	if (dt <= 0) return;
	const [vx, vz] = [(pose.x - p.x) / dt, (pose.z - p.z) / dt];
	const [ax, az] = p.known ? [(vx - p.vx) / dt, (vz - p.vz) / dt] : [0, 0];
	const first = !p.known;
	p.x = pose.x;
	p.z = pose.z;
	p.vx = vx;
	p.vz = vz;
	p.known = true;
	if (first) return;
	const soft = share(dt, 0.12);
	p.pushAhead += (clamp(ax * pose.fx + az * pose.fz, -5, 5) - p.pushAhead) * soft;
	p.pushLeft += (clamp(ax * pose.fz - az * pose.fx, -5, 5) - p.pushLeft) * soft;
	const give = placeOf(p)?.sit ? GIVES.sits : p.holds ? GIVES.holds : GIVES.stands;
	const n = Math.max(1, Math.ceil(dt / 0.02));
	const h = dt / n;
	for (let i = 0; i < n; i++) {
		p.rockAhead += pull(-p.pushAhead * give - p.swayAhead, p.rockAhead) * h;
		p.rockLeft += pull(-p.pushLeft * give - p.swayLeft, p.rockLeft) * h;
		p.swayAhead += p.rockAhead * h;
		p.swayLeft += p.rockLeft * h;
	}
}
const pull = (gap: number, v: number) => gap * STIFF * STIFF - 2 * DAMP * STIFF * v;

function walks(p: Passenger, wish: Wish, dt: number, time: number): void {
	const going = Math.hypot(wish.ahead, wish.side);
	const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
	const k = going > 1 ? PACE / going : PACE;
	// Clockwise from ahead means towards the right, which is less left.
	p.goAhead += ((cos * wish.ahead - sin * wish.side) * k - p.goAhead) * share(dt, 0.18);
	p.goLeft += (-(sin * wish.ahead + cos * wish.side) * k - p.goLeft) * share(dt, 0.18);
	p.ahead += p.goAhead * dt;
	const room = roomOf(p);
	const half = Math.max(room.floor.half - MARGIN, 0);
	p.left = clamp(p.left + p.goLeft * dt, -half, half);
	// Seats and poles stand on both sides of the aisle; whoever gets up steps out into it.
	if (room.poles) {
		const [right, left] = wayAt(room, p.ahead, ELBOW) as [number, number];
		const off = clamp(p.left, right, left) - p.left;
		p.left += clamp(off, -SIDLE * dt, SIDLE * dt);
	}
	through(p, room, time);
	const now = roomOf(p);
	const { front, back } = now.floor;
	const last = p.ride.cabins.length - 1;
	const more = [now.open.back && p.body < last, now.open.front && p.body > 0];
	p.ahead = clamp(
		p.ahead,
		more[0] ? back - 1 : back + (now.floor.bench ?? MARGIN),
		more[1] ? front + 1 : front - MARGIN
	);
	p.holds = now.seats.some(
		({ at, holds }) => holds && Math.hypot(at[0] - p.left, at[2] - p.ahead) < GRIP
	);
}

/** Turns the head, as far as the place lets it. */
function looks(p: Passenger, wish: Wish, dt: number): void {
	const place = placeOf(p);
	p.yaw += wish.turn + wish.spin * dt * 1.5;
	p.pitch = clamp(p.pitch + wish.tilt, -1.2, 1.2);
	const most = place?.turn ?? (place?.sit ? NECK : Infinity);
	if (!place || most === Infinity) return;
	const off = swing(-place.face, p.yaw);
	const past = clamp(off, -most, most);
	// Whoever sits down turns to where the seat looks, unless they look round themselves.
	p.turns = wish.turn || wish.spin ? 0 : Math.max(p.turns - dt, 0);
	if (p.turns) p.yaw -= off * share(dt, 0.28);
	// A neck does not stop like a door: it comes back softly.
	if (past !== off) p.yaw += (past - off) * share(dt, 0.08);
}

/** The speed of somebody who lets themselves down into a place: gently off, and gently there. */
const settles = (gap: number, v: number, dt: number): number =>
	(v + gap * EASY * EASY * dt) / (1 + EASY * dt) ** 2;

/** One step inside. False when the thing is gone from the city, and its guest must be let out. */
export function rideOn(p: Passenger, wish: Wish, dt: number, time: number): boolean {
	p.age += dt;
	if (!p.ride.pose(time, p.body, pose)) return false;
	if (p.climb) {
		p.climb.t += dt;
		sway(p, dt);
		return true;
	}
	looks(p, wish, dt);
	const going = Math.hypot(wish.ahead, wish.side);
	const room = roomOf(p);
	const place = placeOf(p);
	if (place?.works) rows(p, place, wish, dt, time);
	else if (going > 0.3 && !seated(room)) p.seat = -1;
	const now = placeOf(p);
	if (now) {
		p.goLeft = settles(now.at[0] - p.left, p.goLeft, dt);
		p.goAhead = settles(now.at[2] - p.ahead, p.goAhead, dt);
		p.left += p.goLeft * dt;
		p.ahead += p.goAhead * dt;
		p.holds = now.holds ?? false;
	} else walks(p, wish, dt, time);
	p.rises = settles(eyeOf(now) - p.tall, p.rises, dt);
	p.tall += p.rises * dt;
	if (!p.ride.pose(time, p.body, pose)) return false;
	p.ride.trip(time, trip);
	if (trip.doors < 0.1) p.fresh = false;
	sway(p, dt);
	return true;
}

/** Keeps a head that gives way inside the walls. */
function within(p: Passenger, room: Room, h: Head): void {
	const { floor } = room;
	const half = Math.max(floor.half, Math.abs(p.left)) - (seated(room) ? 0 : 0.14);
	h.left = clamp(h.left, -half, half);
	h.up = Math.min(h.up, floor.up + floor.ceiling - 0.12);
}

export function passengerCam(p: Passenger, time: number, out: Cam, calm = 1): Cam {
	const room = roomOf(p);
	p.ride.pose(time, p.body, pose);
	if (p.climb) headAt(p.climb, p.climb.t, head);
	else {
		headOf(p, head);
		head.left += p.swayLeft * calm;
		head.ahead += p.swayAhead * calm;
		within(p, room, head);
	}
	outward(pose, head.left, head.up, head.ahead, out);
	// The head goes with the floor: up a slope and tipped with the rails in a curve.
	const [slope, lean] = [Math.asin(clamp(pose.fy, -0.5, 0.5)), pose.lean ?? 0];
	const [sin, cos] = [Math.sin(head.yaw), Math.cos(head.yaw)];
	const tied = p.climb ? (p.climb.leaves ? 1 - through01(p.climb) : through01(p.climb)) : 1;
	out.yaw = headingOf(pose) + head.yaw;
	out.pitch = head.pitch + (slope * cos + lean * sin) * tied;
	out.roll = (slope * sin - lean * cos) * tied;
	out.fov = 62;
	if (p.ride.tumbles && !p.climb) headIn(pose, head.yaw, head.pitch, out);
	return out;
}
const through01 = (c: Climb) => clamp(c.t / c.lasts, 0, 1);
