// One walker for everything that moves. On foot, with the drone and at a wheel one moves as ever
// (move/mover.ts); this adds the art of getting a lift, and joins the two so that no change is a
// cut: pavement, tram, pavement, car, boat. The one zoom works from every seat, and hangs on the
// vehicle for as long as one belongs to it.
import type { Rides } from '../move/ride';
import {
	newMover,
	glide,
	type Mover,
	release,
	stand,
	step,
	type Town as Streets
} from '../move/mover';
import { newHint } from '../move/change';
import { seat, tied } from '../move/eye';
import { taken } from '../move/fellows';
import { lends } from '../move/lent';
import { EYE } from '../move/walk';
import { type Cam, newWish, type Wish } from '../move/wish';
import { WALK, type View } from '../zoom';
import {
	alight,
	board,
	type Passenger,
	passengerCam,
	placeNear,
	placeOf,
	rideOn,
	roomOf,
	take,
	trip
} from './aboard';
import { between, coast, noted } from '../move/camera';
import { crosses } from './climb';
import { Diary } from './diary';
import { doorAt, heads, newFound, walksInto, wayOut } from './doors';
import { ashore, type Foot, type Outside } from './landing';
import { type Offer, type Offers, seated } from './offer';
import { entranceAt, itsDoor, type Led, leads, sets, waits } from './queue';

/** Somebody at the kerb with a hand out. Whoever drives there reads it, and may stop. */
export type Hail = {
	/** Whether a place is one where somebody could stop. */
	beside(at: Foot): boolean;
	/** The hand is out: called every step. */
	wave(at: Foot, eye: Cam, time: number): void;
	/** It is down again. */
	rest(time: number): void;
};

/** The city as somebody meets it who takes lifts. */
export type Town = Omit<Streets, 'rides'> &
	Outside & {
		offers: readonly Offers[];
		hail?: Hail;
		fields?: readonly Field[];
		/** Lets a walker step out of the way of whoever comes. */
		aside?(at: Foot, dt: number): void;
	};
/** Something that has to know where the eye is, to change what nobody sees. */
export type Field = { seen(eye: Cam, time: number): void };

/** What the one key would do now. The interface puts it into words. */
export type Say = {
	does:
		| ''
		| 'board'
		| 'leave'
		| 'sit'
		| 'stand'
		| 'hail'
		| 'wait'
		| 'stop'
		| 'asked'
		| 'work'
		| 'rest'
		| string;
	kind: string;
	line: string;
	to: string;
	stop: string;
	/** It goes no farther than this stop. */
	last?: boolean;
};

export type Traveller = {
	m: Mover;
	on: Passenger | null;
	/** The hand is out since this second, or -1; and where one stood then. */
	hand: number;
	stood: Foot;
	/** On the way to a ride that was asked for at its entrance. */
	led: Led | null;
	/** Whoever drives has been asked to stop. */
	asked: boolean;
	say: Say;
	diary: Diary;
	/** Where the zoom was going in the step before. */
	aimed: number;
};

/** Metres from which a door can be entered with the key. */
const DOOR = 1.9;
/** Zooms at which a view over the street begins; between 0 and this the eye would be in the earth. */
const OVER = 0.16;
/** Seconds from the seat to one's own view when what one sat in is gone. */
const LET = 1.6;
/** Seconds before the doors shut for good at which whoever is still aboard gets off. */
const ALL_OUT = 4;

const quiet = newWish();
const own = newHint();
const found = newFound();
const foot: Foot = { x: 0, y: 0, z: 0 };
const none: { rides: readonly Rides[] } = { rides: [] };
const plain = {} as Streets;
/** The city for move/mover.ts, without anything to ride in: getting on is done here. */
const bare = (town: Town): Streets => Object.assign(plain, town, none);
lends(() => {
	for (const name of Object.keys(plain)) delete (plain as Record<string, unknown>)[name];
	found.ride = null;
});

export const newSay = (): Say => ({ does: '', kind: '', line: '', to: '', stop: '' });

export function newTraveller(view: View, m: Mover = newMover(view)): Traveller {
	return {
		...{ m, on: null, hand: -1, stood: { x: 0, y: 0, z: 0 }, led: null, asked: false },
		...{ say: newSay(), diary: new Diary(), aimed: 0 }
	};
}

/** Moves everything on by `dt` to the second `time` and gives back the camera. */
export function travel(t: Traveller, wish: Wish, dt: number, time: number, town: Town): Cam {
	const { m } = t;
	for (const offer of town.offers) offer.to(time, town.air.hour);
	if (t.on) aboard(t, wish, dt, time, town);
	else walking(t, wish, dt, time, town);
	for (const field of town.fields ?? []) field.seen(m.cam, time);
	t.diary.note(m.cam, t.on, t.say, time, dt);
	t.aimed = m.aim;
	return m.cam;
}

/** On foot, in the air or at a wheel: as ever, with an eye for whoever could take one along. */
function walking(t: Traveller, wish: Wish, dt: number, time: number, town: Town): void {
	const { m, say } = t;
	const ours = say.does !== '';
	Object.assign(quiet, wish);
	quiet.act = wish.act && !ours;
	const { led } = t;
	if (led && (m.way !== 'foot' || wish.act || !leads(led, quiet, m.walker, dt, time))) t.led = null;
	bare(town);
	m.hint = own;
	step(m, quiet, dt, time, plain);
	const w = m.walker;
	if (m.way !== 'foot' || m.view.zoom >= WALK || m.leaving) {
		lower(t, time, town);
		t.led = null;
		say.does = '';
		return;
	}
	town.aside?.(w, dt);
	const act = ours && wish.act;
	// Nobody gets on where everybody has to get off.
	const door = doorAt(town.offers, time, w, DOOR, found) && !lastOf(found.ride!, time);
	// Nobody who passes a table sits down at it: a place that asks something is taken with the key.
	const walks = (wish.ahead || wish.side) && door && !found.ride!.asks;
	const goes = t.led ? door && itsDoor(t.led, found) : walks && heads(found, time, w, w.vx, w.vz);
	if (door && ((act && say.does === 'board') || goes)) {
		enter(t, time, town);
		return;
	}
	if (act && say.does === 'hail') {
		t.hand = time;
		Object.assign(t.stood, { x: w.x, y: w.y, z: w.z });
	} else if (act && say.does === 'wait') lower(t, time, town);
	if (t.hand >= 0) {
		// Whoever walks off does not want a lift any more.
		if (Math.hypot(w.x - t.stood.x, w.z - t.stood.z) > 3) lower(t, time, town);
		else town.hail!.wave(w, m.cam, time);
	}
	if (t.led || (!door && t.hand < 0 && entranceAt(town.offers, w))) queues(t, act, time, town);
	else if (door) {
		found.ride!.trip(time, trip);
		tellOf(say, 'board', found.ride!);
	} else if (t.hand >= 0) tellOf(say, 'wait');
	else if (own.does === '' && town.hail?.beside(w)) tellOf(say, 'hail');
	else say.does = '';
	if (say.does) m.hint = say as never;
}

/** Before an entrance: asks for the ride, or tells how long it will be. */
function queues(t: Traveller, act: boolean, time: number, town: Town): void {
	const { say } = t;
	const w = t.m.walker;
	if (!t.led) {
		const entrance = entranceAt(town.offers, w)!;
		const runs = entrance.runs();
		if (act && runs && say.does === 'ride') t.led = sets(entrance, w, time);
		else {
			tellOf(say, runs ? 'ride' : 'closed', entrance.offer);
			say.line = runs ? entrance.offer.sign! : entrance.hours;
			return;
		}
	}
	tellOf(say, 'queue', t.led.in.offer);
	say.stop = waits(t.led, w, time);
}

function lower(t: Traveller, time: number, town: Town): void {
	if (t.hand >= 0) town.hail?.rest(time);
	t.hand = -1;
}

/** Whether it stands at the last stop there is, or comes to it next. */
const lastOf = (ride: Offer, time: number): boolean => (ride.ends?.(time) ?? Infinity) < Infinity;

function tellOf(say: Say, does: string, ride?: Offer): void {
	say.does = does;
	say.kind = ride?.sign ?? ride?.kind ?? '';
	say.line = ride ? trip.line : '';
	say.to = ride ? trip.to : '';
	say.stop = ride ? trip.stop : '';
	say.last = false;
}

/** Through the door found last. */
function enter(t: Traveller, time: number, town: Town): void {
	const { m } = t;
	lower(t, time, town);
	t.led = null;
	t.on = board(found.ride!, found.body, found.door, m.cam, time);
	t.asked = false;
	m.way = 'ride';
	// Whoever draws what is around a seat reads the same words as before.
	m.rider = t.on as never;
	m.view.zoom = m.aim = 0;
	m.lift = m.rise = 0;
	m.chase = m.cam.yaw;
	t.say.does = '';
}

/** Up out of the earth in one go, or back into the seat: nothing to see is in between. */
function overground(t: Traveller, y: number, x: number, z: number, town: Town): number {
	const { m } = t;
	const ground = town.space.height(x, z);
	if (y > ground - 2) return y;
	if (m.aim > 0 && m.aim < OVER) m.aim = m.aim > t.aimed ? OVER : 0;
	return ground;
}

function aboard(t: Traveller, wish: Wish, dt: number, time: number, town: Town): void {
	const { m } = t;
	const p = t.on!;
	town.street?.warn(null);
	if (!rideOn(p, wish, dt, time)) {
		left(t, town);
		// One still has the pace of what has just gone.
		coast(m.drift, m.from, dt);
		Object.assign(m.cam, m.from);
		return;
	}
	if (p.climb) climbs(t, time, town);
	if (!t.on) return;
	passengerCam(p, time, seat, m.calm);
	bare(town);
	const y = overground(t, seat.y - EYE, seat.x, seat.z, town);
	tied(m, seat.x, y, seat.z, seat.yaw, dt, plain);
	if (m.glide < 1) {
		m.glide = Math.min(m.glide + dt / m.lasts, 1);
		between(m.from, m.cam, m.glide, m.cam);
	}
	if (p.climb) t.say.does = '';
	else decides(t, wish, time, town);
	noted(m.drift, m.cam, dt);
	m.hint = t.say as never;
}

/** The end of a climb, or back again when the door shuts before one is through. */
function climbs(t: Traveller, time: number, town: Town): void {
	const p = t.on!;
	const c = p.climb!;
	const { ride } = p;
	if (!ride.open && c.t < crosses(c)) {
		ride.trip(time, trip);
		// In the next frame it is a good deal narrower.
		if (trip.doors < 0.6) {
			c.leaves = !c.leaves;
			c.t = c.lasts - c.t;
		}
	}
	if (c.t < c.lasts) return;
	p.climb = null;
	if (!c.leaves) {
		ride.tell?.('in', time);
		return;
	}
	passengerCam({ ...p, climb: c }, time, seat, 0);
	ride.tell?.('out', time);
	const { space } = town;
	const y = space.floor(seat.x, seat.y - EYE + 0.2, seat.z);
	feet(t, seat.x, y, seat.z);
}

/** Back on one's own feet, looking the way one did. */
function feet(t: Traveller, x: number, y: number, z: number): void {
	const { m } = t;
	const { yaw, pitch } = seat;
	const { aim } = m;
	glide(m, 0.35);
	stand(m, x, y, z, yaw, pitch);
	m.aim = aim;
	m.lift = m.rise = 0;
	m.rider = null;
	t.on = null;
	t.say.does = '';
}

/** What one sat in is gone, at the end of its line: one stands above it in the street. */
function left(t: Traveller, town: Town): void {
	const { m } = t;
	t.on = null;
	t.say.does = '';
	bare(town);
	const { x, z, yaw, pitch } = m.cam;
	const y = town.space.height(x, z);
	const buried = m.cam.y < y;
	release(m, plain);
	const near = m.view.zoom < WALK && (buried || m.cam.y < y + 4);
	if (near && ashore({ x, y, z }, 0, { ...town, busy: undefined }, foot)) {
		const { aim } = m;
		glide(m, LET);
		stand(m, foot.x, foot.y, foot.z, yaw, pitch);
		m.aim = aim;
	} else if (buried) glide(m, LET);
}

/** What somebody may want while it drives: a seat first, then to be let out, then to stand up. */
function wants(t: Traveller, p: Passenger, free: boolean): string {
	const place = placeOf(p);
	const asks = !!p.ride.tell && !place?.works;
	if (seated(roomOf(p))) return asks ? (t.asked ? 'asked' : 'stop') : '';
	if (!place?.sit && free) return 'sit';
	if (asks && !t.asked) return 'stop';
	return place?.sit ? 'stand' : '';
}

/** Seconds for which somebody who has just sat down stays there, though they still walk. */
const SETTLES = 2.4;
/** Whoever sits at a table gets up by walking off. */
const rises = (p: Passenger, wish: Wish, exit: number): boolean =>
	exit !== -1 && p.age > SETTLES && Math.hypot(wish.ahead, wish.side) > 0.5;

/** What the key does aboard, and what walking does. */
function decides(t: Traveller, wish: Wish, time: number, town: Town): void {
	const { m, say } = t;
	const p = t.on!;
	const { ride } = p;
	// From above one's own steps lead away from the vehicle.
	if ((wish.ahead || wish.side) && m.view.zoom > WALK * 2.5) {
		left(t, town);
		return;
	}
	const exit = p.fresh && !ride.open ? -1 : wayOut(p, time, town, foot);
	ride.trip(time, trip);
	const asks = ride.asks?.(time);
	if (asks && !rises(p, wish, exit)) {
		tellOf(say, asks, ride);
		if (wish.act) ride.does?.(asks, time);
		return;
	}
	const free = placeNear(p, (q, i) => q.sit && !q.works && !taken(ride, p.body, i));
	if (exit !== -1) {
		// Whoever stays inside may ask again.
		t.asked = false;
		tellOf(say, 'leave', ride);
		say.last = lastOf(ride, time);
		const out = say.last && ride.ends!(time) < ALL_OUT;
		if (wish.act || asks || out || (!seated(roomOf(p)) && walksInto(p, exit))) {
			alight(p, exit, foot, time);
			return;
		}
	} else tellOf(say, wants(t, p, free !== -1), ride);
	if (!wish.act) return;
	if (say.does === 'stop') {
		t.asked = true;
		ride.tell!('stop', time);
	} else if (say.does === 'sit') take(p, free);
	else if (say.does === 'stand') p.seat = -1;
}
