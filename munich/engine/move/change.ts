// The one key: what it would do here and now, and doing it. Near a door one gets on, beside a
// parked car one gets in, looking up at the sky one lets the drone go.
import {
	board,
	doorNear,
	seatNear,
	sit,
	stepOut,
	trip,
	walksOut,
	wayOut,
	type Way
} from './aboard';
import { parked } from './drive';
import { bringDown, launch } from './drone';
import { lends } from './lent';
import { type MakeName, MAKES } from './makes';
import { freeSpot, glide, type Mover, stand, type Town } from './mover';
import { type Kind, newPose, outward, type Ride } from './ride';
import type { Space } from './space';
import { freed } from './turn';
import type { Stand, Yard } from './yard';
import { EYE, GIRTH, TALL } from './walk';
import { WALK } from '../zoom';

/** What the key would do. The interface puts it into words. */
export type Hint = {
	does:
		| ('' | 'fly' | 'land' | 'board' | 'leave' | 'sit' | 'stand')
		| ('drive' | 'cycle' | 'out' | 'brake');
	/** The vehicle, its line and its end; the stop where one gets off. */
	kind: Kind | MakeName | '';
	line: string;
	to: string;
	stop: string;
};
export const newHint = (): Hint => ({ does: '', kind: '', line: '', to: '', stop: '' });

/** Metres from which a door and a car are close enough. */
const DOOR = 1.7;
const CAR = 1.3;
/** Looking up this far means the sky. */
const SKY = 0.33;
/** Metres over the street up to which a small drone may fly: the law's 120. */
const HIGH = 120;

const pose = newPose();
const inner = { x: 0, y: 0, z: 0 };
const way: Way = { ride: null, body: 0, door: 0, far: 0, into: 0 };

/** The open door in front of somebody on foot, in `way`. */
function door(m: Mover, time: number, town: Town, list: Ride[]): boolean {
	const w = m.walker;
	for (const rides of town.rides) {
		const n = rides.near(time, w.x, w.y, w.z, 6, list);
		if (n && doorNear(list, n, time, w, DOOR, way).ride) return true;
	}
	return false;
}

/** The vehicle beside somebody, in `found`. */
const found = { yard: null as Yard | null, i: -1 };
lends(() => (way.ride = found.yard = null));
function vehicle(x: number, z: number, town: Town): boolean {
	for (const yard of town.yards) {
		found.i = yard.parked(x, z, CAR);
		found.yard = yard;
		if (found.i !== -1 && leaves(yard.place(found.i), town.space)) return true;
	}
	return false;
}

/** Whether a car can pull out: boxed in between two others it stays where it is. */
function leaves(p: Stand, space: Space): boolean {
	const { wheels, length, width } = MAKES[p.kind];
	if (wheels === 2) return true;
	const r = width / 2 - 0.1;
	return [1, -1].some((way) =>
		[0.15, 1.3].every((more) => {
			const o = way * (length / 2 + r + more);
			return space.free(p.x + p.fx * o, p.y, p.z + p.fz * o, r, 1.4);
		})
	);
}

function say(h: Hint, does: Hint['does'], ride?: Ride | null, stop = ''): void {
	h.does = does;
	h.kind = ride?.kind ?? '';
	h.line = ride ? trip.line : '';
	h.to = ride ? trip.to : '';
	h.stop = stop;
}

/** Fills `m.hint` with the obvious thing. */
export function suggest(m: Mover, time: number, town: Town, list: Ride[]): void {
	const { hint: h } = m;
	if (m.way === 'drone') say(h, m.drone!.age > 1.5 && !m.drone!.landing ? 'land' : '');
	else if (m.way === 'wheel') {
		// Nobody gets off while it rolls, and whoever wants to has to know why not.
		say(h, Math.abs(m.wheels!.v) < 1 ? 'out' : 'brake');
		h.kind = m.wheels!.make;
	} else if (m.way === 'ride') {
		const r = m.rider!;
		// Whoever has just got on wants a seat, not the street.
		const out = !r.fresh && wayOut(r, time) !== -1;
		const rest = r.seat !== -1 ? 'stand' : seatNear(r) === -1 ? '' : 'sit';
		say(h, out ? 'leave' : rest, r.ride, trip.stop);
	} else onFoot(m, time, town, list);
}

function onFoot(m: Mover, time: number, town: Town, list: Ride[]): void {
	const { hint: h, walker: w } = m;
	if (m.leaving) say(h, '');
	else if (m.view.zoom >= WALK) {
		// Low over the city the eye can go on as a drone, from right where it is.
		const over = m.cam.y - town.space.height(m.cam.x, m.cam.z);
		say(h, over < HIGH && Math.abs(m.aim - m.view.zoom) < 0.02 ? 'fly' : '');
	} else if (door(m, time, town, list)) {
		way.ride!.trip(time, trip);
		say(h, 'board', way.ride);
	} else {
		const kind = !m.wheels && vehicle(w.x, w.z, town) ? found.yard!.place(found.i).kind : '';
		if (kind) say(h, kind === 'bike' || kind === 'cargo' ? 'cycle' : 'drive');
		else say(h, w.pitch > SKY && !town.space.under(w.x, w.y, w.z) ? 'fly' : '');
	}
}

/** Gets in at the door of a parked vehicle. */
function takeWheel(m: Mover, town: Town): void {
	const { yard, i } = found;
	const p = yard!.place(i);
	const w = parked(p.kind, p.x, p.z, Math.atan2(p.fx, -p.fz), town.space, p.y);
	// A bicycle is lifted out of its rack and turned to where one can ride.
	if (MAKES[p.kind].wheels === 2) {
		town.space.crowded = 0;
		for (const other of town.yards) other.crowd(town.space, p.x, p.z, 20, other === yard ? i : -1);
		freed(w, town.space);
	}
	m.wheels = w;
	m.yard = yard;
	m.mine = i;
	m.way = 'wheel';
	m.rolling = false;
	m.chase = w.yaw;
	m.view.zoom = m.aim = 0;
	yard!.put(i, w, false, 1);
	glide(m, 1.2);
}

/** Gets out at the driver's side, or wherever there is room. */
function getOut(m: Mover, town: Town): void {
	const w = m.wheels!;
	const { width, length } = MAKES[w.make];
	const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
	const { space } = town;
	const beside = width / 2 + GIRTH + 0.15;
	const ends = length / 2 + GIRTH + 0.2;
	const ways = [
		[-beside, 0.3],
		[beside, 0.3],
		[-beside, -1],
		[beside, -1],
		[0, -ends],
		[0, ends]
	] as const;
	const at = { x: w.x, y: w.y, z: w.z };
	const room = ways.some(([side, ahead]) => {
		at.x = w.x + cos * side + sin * ahead;
		at.z = w.z + sin * side - cos * ahead;
		at.y = space.floor(at.x, w.y + 0.2, at.z);
		return space.free(at.x, at.y, at.z, GIRTH, TALL);
	});
	if (!room && !freeSpot(at, space, false, 12)) return;
	m.rolling = true;
	glide(m, 1);
	stand(m, at.x, at.y, at.z, w.yaw + w.look);
}

function getOff(m: Mover, exit: number, time: number, town: Town): void {
	const at = stepOut(m.rider!, exit, time, town.space);
	if (!at) return;
	glide(m, 1.1);
	stand(m, at.x, at.y, at.z, at.yaw);
	m.rider = null;
}

/** Whoever walks out of an open door is in the street. */
export function walkOff(m: Mover, time: number, town: Town): void {
	const exit = walksOut(m.rider!, time);
	if (exit !== -1) getOff(m, exit, time, town);
}

/** The drone comes down where one can stand, and there one stands. */
function land(m: Mover, town: Town): void {
	const d = m.drone!;
	const { space } = town;
	const at = { x: d.x, y: space.floor(d.x, d.y, d.z), z: d.z };
	const here = space.free(at.x, at.y, at.z, GIRTH, TALL);
	if (!here && !freeSpot(at, space)) return;
	if (d.y - at.y < EYE + 1.2 && here) arrive(m, at.y);
	else bringDown(d, at.x, at.z, at.y + EYE);
}

/** Takes the drone out of the air and stands where it was. */
export function arrive(m: Mover, floor: number): void {
	const d = m.drone!;
	glide(m, 0.9);
	stand(m, d.x, floor, d.z, d.yaw, Math.max(d.pitch, -0.3));
	m.drone = null;
}

/** Does what the hint says. */
export function act(m: Mover, time: number, town: Town, list: Ride[]): void {
	suggest(m, time, town, list);
	const w = m.walker;
	switch (m.hint.does) {
		case 'fly': {
			const [{ x, y, z, yaw, pitch }, hand] = [m.cam, m.view.zoom < WALK];
			m.drone = launch(x, y, z, hand ? w.yaw : yaw, hand ? w.pitch : pitch, town.space, hand);
			m.way = 'drone';
			m.view.zoom = m.aim = 0;
			// One looks down at the hand, sees it rise, and then goes along with it.
			glide(m, hand ? 1.4 : 0.6, hand ? 0.8 : 0);
			break;
		}
		case 'land':
			land(m, town);
			break;
		case 'drive':
		case 'cycle':
			takeWheel(m, town);
			break;
		case 'out':
			getOut(m, town);
			break;
		case 'board':
			getOn(m, time);
			break;
		case 'leave':
			getOff(m, wayOut(m.rider!, time), time, town);
			break;
		case 'sit':
			sit(m.rider!, seatNear(m.rider!));
			break;
		case 'stand':
			m.rider!.seat = -1;
			break;
	}
}

/** Whoever walks into an open door is on board, without any key. */
export function walkIn(m: Mover, time: number, town: Town, list: Ride[]): void {
	if (!door(m, time, town, list) || way.far > 0.62 || !way.into) return;
	const w = m.walker;
	const cabin = way.ride!.cabins[way.body]!;
	way.ride!.pose(time, way.body, pose);
	const at = cabin.doors[way.door]!.at;
	outward(pose, 0, at[1], at[2], inner);
	const [dx, dz] = [inner.x - w.x, inner.z - w.z];
	if ((w.vx * dx + w.vz * dz) / Math.max(Math.hypot(dx, dz), 0.1) > 0.35) getOn(m, time);
}

/** Through the open door found last. */
function getOn(m: Mover, time: number): void {
	m.rider = board(way.ride!, way.body, way.door, m.walker.yaw, time);
	m.way = 'ride';
	m.view.zoom = m.aim = 0;
	m.chase = m.walker.yaw;
	glide(m, 1);
}
