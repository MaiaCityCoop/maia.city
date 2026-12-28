// One person in the city, whichever way they move: on foot and up into the one zoom, with the small
// drone, at a wheel, or riding along. Each way is a function of its own; this joins them so that
// the eye never jumps, and leads every way back to the one zoom.
import type { Walls } from '../../city/outlines';
import type { Air } from '../part';
import { move, settle, type View, WALK } from '../zoom';
import { type Rider, rideOn, riderCam } from './aboard';
import { between, coast, type Drift, newDrift, noted, viewFrom } from './camera';
import { act, arrive, type Hint, newHint, suggest, walkIn, walkOff } from './change';
import { Crumbs } from './crumbs';
import { type Drone, droneCam, flyDrone } from './drone';
import { drive, driverCam, sideOf, type Wheels } from './drive';
import { footCam, seat, sink, tied, gaze } from './eye';
import { type Flight, fly } from './flight';
import { gently, type Grip, hold, pin } from './grip';
import { lends } from './lent';
import type { Ride, Rides } from './ride';
import type { Space } from './space';
import { type Guest, guestOf, type Street } from './street';
import { walked } from './turn';
import type { Yard } from './yard';
import { EYE, GIRTH, standing, TALL, walk, type Walker } from './walk';
import { WayOut } from './wayout';
import { type Cam, clamp, newCam, share, swing, type Wish } from './wish';

/** Up to this zoom one still belongs to the vehicle one is in, and sees it from behind. */
export const TIED = 0.3;
/** Places a frame that the search for a way out looks at. */
const LOOKS = 12;
/** Metres around a mover in which vehicles are told apart. */
const CROWD = 14;

/** The city as a mover meets it. */
export type Town = {
	space: Space;
	walls?: Walls;
	air: Air;
	rides: readonly Rides[];
	/** Where vehicles stand that one may take. */
	yards: readonly Yard[];
	street?: Street;
};

export type Mover = {
	way: 'foot' | 'drone' | 'wheel' | 'ride';
	/** The one zoom; on foot its place is that of the feet. */
	view: View;
	/** Where the zoom is going, and how fast it is on the way there. */
	aim: number;
	pace: number;
	walker: Walker;
	drone: Drone | null;
	wheels: Wheels | null;
	/** Whose vehicle one drives, and its number there. */
	yard: Yard | null;
	mine: number;
	/** Left in motion, a vehicle still brakes until it stands. */
	rolling: boolean;
	rider: Rider | null;
	crumbs: Crumbs;
	/** For whoever came by train: the way up, looked for as soon as they stand on a platform. */
	out: WayOut;
	/** True while scrolling out pulls the eye back along the way in, and how fast it does. */
	leaving: boolean;
	hurry: number;
	/** The finished camera, the one it glides from, and how far that glide is. */
	cam: Cam;
	from: Cam;
	glide: number;
	lasts: number;
	drift: Drift;
	/** How much the roofs around push the zoom up now, and how fast that changes. */
	lift: number;
	rise: number;
	/** What share of its way back a wall behind takes from the eye, and how fast that changes. */
	pull: number;
	tug: number;
	/** The turn of the camera behind a vehicle. */
	chase: number;
	hint: Hint;
	/** A finger on the city from above, and the way to a place somebody pointed at. */
	grip: Grip | null;
	flight: Flight | null;
	/** 1 lets the head nod and sway, 0 keeps it still. */
	calm: number;
};

export function newMover(view: View): Mover {
	return {
		way: 'foot',
		view,
		aim: view.zoom,
		pace: 0,
		walker: standing(view.x, 0, view.z, view.yaw, 0),
		drone: null,
		wheels: null,
		yard: null,
		mine: -1,
		rolling: false,
		rider: null,
		crumbs: new Crumbs(),
		out: new WayOut(),
		leaving: false,
		hurry: 0,
		cam: newCam(),
		from: newCam(),
		glide: 1,
		lasts: 1,
		drift: newDrift(),
		...{ lift: 0, rise: 0, pull: 0, tug: 0 },
		chase: 0,
		...{ hint: newHint(), grip: null, flight: null },
		calm: 1
	};
}

/** From here the eye glides to wherever the next way of moving puts it, after a wait if asked. */
export function glide(m: Mover, seconds: number, wait = 0): void {
	Object.assign(m.from, m.cam);
	m.glide = -wait / seconds;
	m.lasts = seconds;
	Object.assign(m.drift.on, m.drift.v);
}

/** Puts somebody on their feet at a place. */
export function stand(m: Mover, x: number, y: number, z: number, yaw: number, pitch = 0): void {
	m.way = 'foot';
	m.walker = standing(x, y, z, yaw, pitch);
	m.view = { x, z, yaw, tilt: pitch, zoom: 0 };
	m.aim = 0;
	m.leaving = false;
	m.crumbs.clear();
	m.out.forget();
}

/** Goes back to the one zoom from wherever the eye is now. */
export function release(m: Mover, town: Town): void {
	const { cam } = m;
	const ground = town.space.height;
	m.view = viewFrom(cam, ground);
	m.lift = m.rise = m.pull = m.tug = 0;
	m.drone = null;
	m.rider = null;
	m.rolling = m.wheels !== null;
	m.way = 'foot';
	if (m.view.zoom < WALK) {
		const y = town.space.floor(cam.x, cam.y, cam.z);
		m.walker = standing(m.view.x, y, m.view.z, m.view.yaw, m.view.tilt);
		m.crumbs.clear();
		m.out.forget();
	}
	glide(m, 0.7);
}

/** Straight up to the street, for whoever has no steps of their own to go back. */
function surface(m: Mover, town: Town): void {
	const { height } = town.space;
	const at = { x: m.cam.x, y: height(m.cam.x, m.cam.z), z: m.cam.z };
	freeSpot(at, town.space, true);
	const { aim, cam } = m;
	glide(m, 1.6);
	stand(m, at.x, at.y, at.z, cam.yaw, cam.pitch);
	m.aim = aim;
	m.rider = null;
}

/** A turn of the wheel or a pinch: positive is out. */
export function scroll(m: Mover, by: number, town: Town): void {
	if (!by) return;
	if (m.way === 'drone') {
		release(m, town);
		m.aim = m.view.zoom;
	}
	m.flight = null;
	m.aim = clamp(m.aim + by, 0, 1);
}

function hover(m: Mover, wish: Wish, dt: number, town: Town): void {
	const { walls } = town;
	const wasIn = m.view.zoom < WALK;
	let v = m.view;
	v = {
		...v,
		yaw: v.yaw + wish.turn + wish.spin * dt * 1.4,
		tilt: clamp(v.tilt + wish.tilt, -0.8, 1.2)
	};
	if (wish.ahead || wish.side) v = move(v, wish.ahead, wish.side, dt, wish.fast > 0.5, walls);
	const zoom = sink(m, m.aim, dt, gently(m));
	// The planner's tilt eases out on the way down, so one arrives looking along the street.
	const eases = m.aim < WALK && v.zoom > WALK && !m.grip && !m.flight;
	const tilt = eases ? v.tilt * Math.exp(-dt * 3) : v.tilt;
	const was = v.zoom;
	m.view = { ...v, zoom, tilt };
	if (m.flight) fly(m, was, dt, town);
	else hold(m, was, dt, town);
	if (zoom >= WALK || wasIn) return;
	m.flight = null;
	const over = m.view;
	m.view = settle(m.view, walls);
	const { x, z, yaw } = m.view;
	// Over a roof one lands beside the house: the eye glides there.
	if (Math.hypot(x - over.x, z - over.z) > 0.2) glide(m, 0.9);
	m.walker = standing(x, town.space.floor(x, town.space.height(x, z), z), z, yaw, m.view.tilt);
	if (!town.space.free(x, m.walker.y, z, GIRTH, TALL)) freeSpot(m.walker, town.space);
}

/** The nearest place where a body fits, found in growing rings. */
export function freeSpot(
	at: { x: number; y: number; z: number },
	space: Space,
	/** Only under the open sky. */
	open = false,
	most = 90
): boolean {
	const { x, z } = at;
	for (let r = 0; r < most; r += 0.8)
		for (let a = 0; a < 16; a++) {
			const [u, v] = [x + Math.cos((a / 8) * Math.PI) * r, z + Math.sin((a / 8) * Math.PI) * r];
			const y = space.height(u, v);
			if (!space.free(u, y, v, GIRTH, TALL) || (open && space.under(u, y, v))) continue;
			[at.x, at.y, at.z] = [u, space.floor(u, y, v), v];
			return true;
		}
	return false;
}

/** Out of a church or a station by one's own steps, still looking at what one leaves. */
function retreat(m: Mover, dt: number, town: Town): void {
	const w = m.walker;
	const [x, z] = [w.x, w.z];
	// Faster the farther it is: from the deepest platform the street is some seconds away. Round a
	// corner nobody runs at full speed, and no eye likes to be thrown round it.
	const pace = Math.min(3 + m.crumbs.count * 0.45, 26, 9 / Math.max(m.crumbs.bend(w), 0.1));
	m.hurry += (pace - m.hurry) * share(dt, pace < m.hurry ? 0.06 : 0.3);
	const more = m.crumbs.back(w, m.hurry * dt);
	w.soft = w.y;
	w.vx = w.vz = w.sink = 0;
	if (Math.hypot(x - w.x, z - w.z) > 1e-4) {
		const look = Math.atan2(x - w.x, w.z - z);
		w.yaw += swing(w.yaw, look) * share(dt, 0.7);
		w.pitch += -w.pitch * share(dt, 0.7);
	}
	const roofed = town.space.roofed(w.x, w.y, w.z);
	if (more && (roofed || town.space.under(w.x, w.y, w.z))) return;
	m.leaving = false;
	if (roofed) surface(m, town);
}

/** Under a roof without a step of one's own in from the street, the way out has to be found. */
function seek(m: Mover, roofed: boolean, space: Space): void {
	const { out, crumbs, walker: w } = m;
	if (!roofed) return;
	if (!crumbs.count) out.begin(w.x, w.y, w.z);
	if (out.idle) return;
	out.look(space, m.aim >= WALK ? LOOKS * 8 : LOOKS);
	// One may have walked on meanwhile; the way begins with a straight piece back to it.
	if (out.idle) out.lay(crumbs);
}

/** On foot, and with the same turn of the wheel up into the sky. */
function onFoot(m: Mover, wish: Wish, dt: number, town: Town): void {
	const { space } = town;
	if (m.view.zoom >= WALK) {
		hover(m, wish, dt, town);
		m.crumbs.clear();
		return;
	}
	const w = m.walker;
	const roofed = space.roofed(w.x, w.y, w.z);
	if (m.leaving && m.aim < WALK) m.leaving = false;
	else if (roofed && m.aim >= WALK && m.out.idle && m.crumbs.count) m.leaving = true;
	if (m.leaving) retreat(m, dt, town);
	else {
		m.hurry = 0;
		walk(w, wish, dt, space);
		seek(m, roofed, space);
		// The first crumb lies under the open sky.
		if (!roofed && !space.under(w.x, w.y, w.z)) m.crumbs.clear();
		m.crumbs.drop(w.x, w.y, w.z);
	}
	const v = m.view;
	const held = roofed || m.leaving ? 0 : m.aim;
	v.x = w.x;
	v.z = w.z;
	v.yaw = w.yaw;
	v.tilt = w.pitch;
	v.zoom = sink(m, held, dt);
}

const guest: Guest = { x: 0, z: 0, fx: 0, fz: 1, v: 0, half: 0, wide: 0 };
const still = { ahead: 0, side: 0, up: 0, spin: 0, turn: 0, tilt: 0, fast: 0 };
const brake: Wish = { ...still, hold: true, act: false };

/** A vehicle left while it rolls comes to rest by itself, and two wheels tip onto their stand. */
function rollOut(m: Mover, dt: number, town: Town): void {
	const w = m.wheels!;
	drive(w, brake, dt, town.space, town.air);
	const propped = w.v === 0 ? clamp(m.glide, 0, 1) : 0;
	m.yard?.put(m.mine, w, false, propped);
	if (propped < 1) return;
	m.wheels = null;
	m.rolling = false;
	m.yard = null;
	m.mine = -1;
}

/** Tells the traffic where one is: at a wheel, or on foot in the road. */
function warn(m: Mover, street: Street): void {
	if (m.wheels) street.warn(guestOf(m.wheels, guest));
	else if (m.way === 'foot' && m.view.zoom < WALK) {
		const w = m.walker;
		const v = Math.hypot(w.vx, w.vz);
		Object.assign(guest, { x: w.x, z: w.z, v, half: 0.4, wide: 0.4 });
		guest.fx = v > 0.1 ? w.vx / v : Math.sin(w.yaw);
		guest.fz = v > 0.1 ? w.vz / v : -Math.cos(w.yaw);
		street.warn(guest);
	} else street.warn(null);
}

/** Sets where the zoom goes, for a slider. */
export function zoomTo(m: Mover, zoom: number, town: Town): void {
	if (m.way === 'drone') release(m, town);
	m.flight = null;
	m.aim = clamp(zoom, 0, 1);
}

const list: Ride[] = [];
lends(() => (list.length = 0));

function crowd(m: Mover, town: Town): void {
	const { space } = town;
	space.crowded = 0;
	if (m.way === 'ride' || (m.way === 'foot' && m.view.zoom >= WALK)) return;
	const at = m.way === 'drone' ? m.drone! : m.way === 'wheel' ? m.wheels! : m.walker;
	for (const yard of town.yards)
		yard.crowd(space, at.x, at.z, CROWD, yard === m.yard ? m.mine : -1);
}

/** Moves everything on by `dt` to the second `time` and leaves the camera in `m.cam`. */
export function step(m: Mover, wish: Wish, dt: number, time: number, town: Town): Cam {
	const { space, air, street } = town;
	for (const rides of town.rides) rides.to(time, air.hour);
	crowd(m, town);
	if (wish.act) act(m, time, town, list);
	if (m.rolling && m.wheels) rollOut(m, dt, town);
	if (m.way === 'drone' && m.drone) {
		const d = flyDrone(m.drone, wish, dt, space, air, time);
		if (m.glide < 0.4) gaze(m.from, d, dt);
		droneCam(d, m.cam);
		const floor = space.floor(d.x, d.y, d.z);
		if (d.landing && d.y - floor < EYE + 0.2 && Math.hypot(d.holdX - d.x, d.holdZ - d.z) < 0.5)
			arrive(m, floor);
	} else if (m.way === 'wheel' && m.wheels) {
		const w = m.wheels;
		drive(w, wish, dt, space, air);
		walked(w, sideOf(wish), dt, space);
		const dim = air.night > 0.08 || air.rain > 0.25 || air.fog > 0.4;
		m.yard?.put(m.mine, w, dim, 1 - clamp(m.glide, 0, 1));
		driverCam(w, seat, m.calm);
		tied(m, w.x, w.y, w.z, w.yaw + w.look, dt, town);
		if (m.view.zoom > TIED) release(m, town);
	} else if (m.way === 'ride' && m.rider) {
		if (rideOn(m.rider, wish, dt, time)) {
			riderCam(m.rider, time, seat, m.calm);
			// Behind a train in a tunnel there is only earth: from there the eye rises to the street.
			if (m.aim > 0 && seat.y < space.height(seat.x, seat.z) - EYE) surface(m, town);
			else tied(m, m.rider.x, seat.y - EYE, m.rider.z, seat.yaw, dt, town);
			if (m.view.zoom > TIED) release(m, town);
			else if (m.way === 'ride' && (wish.ahead || wish.side)) walkOff(m, time, town);
		} else if (m.cam.y < space.height(m.cam.x, m.cam.z) - EYE) surface(m, town);
		else release(m, town);
	} else {
		onFoot(m, wish, dt, town);
		footCam(m, dt, town, m.cam);
		pin(m);
		if (m.hint.does === 'board' && (wish.ahead || wish.side)) walkIn(m, time, town, list);
	}
	if (street) warn(m, street);
	suggest(m, time, town, list);
	if (m.glide < 1) {
		m.glide = Math.min(m.glide + dt / m.lasts, 1);
		coast(m.drift, m.from, dt);
		between(m.from, m.cam, Math.max(m.glide, 0), m.cam);
	}
	noted(m.drift, m.cam, dt);
	return m.cam;
}
