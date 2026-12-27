// Moving through the city, joined to the city itself: finds what the city has to offer (streets
// that run, rooms that are open, stations), keeps the mover, and draws what they hold or sit in.
import { Group, Matrix4 } from 'three';
import type { City } from '../city';
import type { HeightAt } from '../../city/height';
import { Guests } from '../guest';
import { Guest } from '../guest/body';
import { Lines } from '../guest/lines';
import type { Offers as Lifts } from '../guest/offer';
import { SwimLook } from '../guest/swim/look';
import type { Part } from '../part';
import type { Baked } from '../parts';
import { bridged } from '../riverside/decks';
import type { Rooms } from '../rooms';
import type { Surfing } from '../play/surf/ride/surfing';
import type { WaterPart } from '../water';
import { chance } from '../traffic/sim/kinds';
import { BUS_LINES, PLATE_COUNT } from '../traffic/look/paper';
import { clothOf, paintOf } from '../traffic/look/stuff';
import { WALK, type View } from '../zoom';
import { poseOf, type Wheels } from './drive';
import type { Drone } from './drone';
import { frameOf, Garage } from './garage';
import { Inside, PLACES } from './inside';
import { INKS, INSIDE } from './paint';
import { Panes } from './panes';
import { Passers } from './passers';
import { MAKES } from './makes';
import { type Mover, newMover, type Town } from './mover';
import type { Offers } from './offers';
import { Record } from './record';
import { newPose, type Rides } from './ride';
import { riverOf } from './river';
import { roomsOf } from './rooms';
import { Shade } from './shade';
import { type Indoors, Space } from './space';
import { bodiesOf } from '../solid/register';
import { standsOf } from './stands';
import { newTouch } from './solids';
import { EYE } from './walk';
import { clocksOf, DIAL } from './things/cockpit';
import { handAt } from './things/dial';
import { CLOCK, HEAD } from './things/motorcycle';
import type { Cam, Wish } from './wish';
import { lampsOf, type Stand, type Yard, yardOf } from './yard';

/** The city as far as it is open to us; what is missing is done without. */
type Open = {
	kit?: { baked: Baked; height: HeightAt };
	rooms?: Rooms;
	/** The stations: floors to walk on, and the trains that stop there. */
	under?: { floors: Indoors; mouths: Indoors; rides: Rides };
	parts?: readonly (Part & Offers)[];
};

/** Things in the garage that are not parked: what the mover holds or sits in. */
const HELD = {
	drone: 0,
	seat: 1,
	wheel: 2,
	rider: 4,
	needle: 5,
	palm: 6,
	self: 7,
	inside: 8
} as const;
const FIRST = HELD.inside + PLACES;
/** Metres up to which a parked thing is drawn, and drawn in full. */
const SEEN = 130;
const FULL = 24;

/** The share that makes a dashboard charcoal and trousers dark, in the traffic's own table. */
const DARK = 0.44;
/** What one sits under a roof in: no rain falls there. */
const ROOFED = new Set(['tram', 'bus', 'ubahn', 'sbahn', 'car', 'van', 'taxi']);
/** Looking down this far one sees one's own legs. */
const DOWN = -0.35;
/** Seconds after which the hand of a drone's pilot is out of the picture. */
const LETS_GO = 1.5;

const pose = newPose();
const [at, turned, shifted] = [new Matrix4(), new Matrix4(), new Matrix4()];
const near = newTouch();

/** The board at the wave, if the wave stands in this city. */
function wave({ scene }: City): Surfing | undefined {
	const all: Surfing[] = [];
	scene.traverse(({ userData: { surfing } }) => surfing && all.push(surfing));
	return all[0];
}

export class Moving {
	readonly mover: Mover;
	readonly town: Town;
	readonly record = new Record();
	/** It hangs in the scene itself: what one holds stays in sight where the city rests. */
	readonly object = new Group();
	/** Whoever takes one along: lines, lifts and boats; and one's own hands and legs. */
	readonly guests: Guests;
	/** Bicycles and what else waits at the racks, and the trains: for guest/spots.ts. */
	readonly racks: { yard: Yard; count: number };
	readonly trains?: Lifts;
	readonly body: Guest;
	readonly swim?: SwimLook;
	private readonly garage: Garage;
	private readonly cars: Inside;
	private readonly panes = new Panes();
	private readonly shade = new Shade();
	private readonly stands: Stand[];
	private readonly passers: Passers[];
	/** Where the last drone left the hand. */
	private readonly hand = { of: null as Drone | null, at: newPose() };
	private now = 0;
	private dt = 0;
	/** How far one had sat down in the boat, while its own picture of a rower is kept out. */
	private sat = -1;

	constructor(
		private readonly city: City,
		view: View
	) {
		const { kit, rooms, under, parts = [] } = city as unknown as Open;
		const list = city.walls?.list ?? [];
		// Bridges and rivers are part of the ground one walks on; the map's land knows neither.
		const height = bridged(city.height);
		// What stands there comes from the map's own land, which knows the walk along the Isar.
		const ground = { height: kit?.height ?? height, list, baked: kit?.baked };
		const space = new Space(height, list, kit?.baked, bodiesOf(ground));
		space.rooms.push(riverOf(height));
		if (rooms) space.rooms.push(roomsOf(rooms, height));
		if (under) space.rooms.push(under.floors, under.mouths);
		for (const { indoors } of parts) if (indoors) space.rooms.push(indoors);
		this.stands = standsOf(space, kit?.baked);
		this.garage = new Garage(FIRST + this.stands.length);
		this.cars = new Inside(rooms);
		this.stands.forEach((s, i) => this.shelve(s, i));
		for (const id of [HELD.palm, HELD.self]) this.garage.dress(id, clothOf(0.05), DARK);
		for (const id of [HELD.seat, HELD.wheel, HELD.needle]) {
			this.garage.turn(id, INSIDE, 0, 0, 0);
			this.garage.write(id, INKS);
			this.garage.dress(id, clothOf(0.05), DARK);
		}
		this.garage.write(HELD.rider, INKS);
		this.garage.dress(HELD.rider, clothOf(0.05), DARK);
		const yard = yardOf(this.stands, (i, w, lit) => this.driven(i, w, lit));
		this.racks = { yard, count: this.stands.length };
		if (under) this.trains = new Lines(under.rides);
		const street = parts.find((p) => p.street)?.street;
		const rides = [...parts.flatMap((p) => p.rides ?? []), ...(under ? [under.rides] : [])];
		this.passers = parts.flatMap(({ walkers }) => (walkers ? [new Passers(walkers)] : []));
		this.town = {
			space,
			...{ walls: city.walls, air: city.air, street },
			rides: street ? [street, ...rides] : rides,
			yards: [yard, ...(street ? [street] : []), ...(this.passers as unknown as Yard[])]
		};
		this.mover = newMover(view);
		const road = parts.find((p) => p.road)?.road;
		const dataOf = (name: string) => city.scene.getObjectByName(name)?.userData;
		const water = parts.find((p) => 'sheet' in p) as WaterPart | undefined;
		const found = { road, ...dataOf('boats'), ...dataOf('games'), sheet: water?.sheet };
		this.guests = new Guests(this.mover, this.town, { ...found, surfing: wave(city) });
		this.body = new Guest(city.renderer);
		const { swim } = this.guests;
		if (swim) this.swim = new SwimLook(city, swim, this.body, this.mover, water!);
		this.object.add(this.garage.mesh, this.panes.object, this.shade.mesh, this.cars.object);
		this.object.add(this.guests.object, this.body.object);
		if (this.swim) this.object.add(this.swim.object);
		city.scene.add(this.object);
	}

	private shelve(s: Stand, i: number): void {
		const id = FIRST + i;
		this.garage.place(id, s);
		this.garage.dress(id, paintOf(chance(i, 5)), chance(i, 6));
		this.garage.turn(id, 64, chance(i, 7) * 6, s.steer, chance(i, 8) * 6);
		// Buses wait with their line on the board; motorcycles have a plate, and inks for clocks.
		const line = Math.floor(chance(i, 9) * BUS_LINES.length);
		this.garage.write(id, s.kind === 'bus' ? line : INKS, Math.floor(chance(i, 10) * PLATE_COUNT));
	}

	private driven(i: number, w: Wheels, lit: boolean): void {
		const { wheels } = MAKES[w.make];
		const roll = (w.run / (wheels === 2 ? 0.33 : 0.48)) % (Math.PI * 2);
		this.garage.place(FIRST + i, this.stands[i]!, -w.dip);
		this.garage.turn(FIRST + i, lampsOf(w, lit), roll, -w.steer, (w.run * 1.25) % (Math.PI * 2));
	}

	/** Brings the mover on by one step, and the camera with them. */
	step(wish: Wish, dt: number, time: number): Cam {
		const { city, town, guests } = this;
		town.air = city.air;
		town.space.season(city.air.season);
		town.walls = city.walls;
		[this.now, this.dt] = [time, dt];
		this.rower(false);
		for (const all of this.passers) all.to(time);
		const cam = guests.step(wish, dt, time);
		// On the board one's own arms belong to play/surf, which draws them.
		if (guests.wave?.on || guests.game?.armed) this.body.object.visible = false;
		else if (!this.swim?.follow(time)) this.body.follow(guests.traveller, time, dt, guests.town);
		this.record.note(cam, dt);
		return cam;
	}

	/** How close the picture may begin: at arm's length in a seat, and beside a wall. */
	get lens(): number {
		const { mover: m, town } = this;
		if (m.way !== 'foot') return 0.1;
		// The water is a hand's breadth under the eye: any farther, and one looks through it.
		if (this.guests.swim?.low(m) || this.guests.wave?.on || this.guests.game?.armed) return 0.06;
		if (m.view.zoom >= WALK) return 0.3;
		const { hands } = this.body.doing;
		if (m.cam.pitch < DOWN || hands.some(({ does }) => does !== 'hang')) return 0.12;
		return town.space.nearest(m.cam, 0.9, near) || town.space.under(m.cam.x, m.cam.y - 1.7, m.cam.z)
			? 0.12
			: 0.3;
	}

	/** Draws what is held, sat in and parked. Called with the camera in its place, before the city. */
	update(time: number): void {
		const { garage, stands, mover: m, city } = this;
		const { x, y, z } = city.camera.position;
		for (let i = 0; i < stands.length; i++) {
			const s = stands[i]!;
			const d = Math.hypot(s.x - x, s.y - y, s.z - z);
			const mine = m.way === 'wheel' && m.mine === i && m.yard?.place(i) === s;
			const model = mine ? this.own(s) : s.kind;
			garage.show(FIRST + i, d > SEEN ? '' : d > FULL && !mine ? `${s.kind} far` : model);
		}
		this.held(time);
		this.seated();
		this.panes.update(m, this.inside, this.now, city.air, this.town.space);
		garage.rear.update(m.way === 'wheel' ? m.wheels : null, this.now, this.town.space);
		this.shade.update(m.way === 'foot' && this.inside ? m.walker : null);
		city.camera.userData.dry = this.dry;
		garage.send(2.2 + 1.8 * (1 - city.air.night));
		const { camera, air } = city;
		this.guests.update({ time, camera, air });
		this.swim?.update(time, this.dt);
		this.body.update({ dt: this.dt, camera, air });
		this.rower(this.body.object.visible);
	}

	/** The lake draws somebody at the oars; as long as one's own body sits there, nobody does. */
	private rower(out: boolean): void {
		const boating = this.guests.hire?.boating;
		if (!boating) return;
		if (out && boating.craft) {
			this.sat = boating.seated;
			boating.seated = Math.min(this.sat, 0.79);
		} else if (this.sat >= 0) {
			boating.seated = this.sat;
			this.sat = -1;
		}
	}

	/** Metres around the eye where no rain falls and no snow: in a car, under a roof. */
	private get dry(): number {
		const { mover: m, town } = this;
		const { x, y, z } = m.cam;
		// The far corner of a car is nearly two metres from its driver.
		const make = m.wheels?.make;
		if (m.way !== 'foot' && m.way !== 'drone' && this.inside)
			return m.way === 'ride'
				? ROOFED.has(m.rider!.ride.kind)
					? 4
					: /^(seat|bench)$/.test(m.rider!.ride.kind) && town.space.roofed(x, y - 1.2, z)
						? 9
						: 0
				: make === 'bus'
					? 3.4
					: MAKES[make!].wheels === 4
						? 2.4
						: 0;
		return m.view.zoom < WALK && town.space.roofed(x, y - 1.6, z) ? 9 : 0;
	}

	/** A bus without glass, a bicycle as it is parked: body/ puts one's own hands on its bars. */
	private own(s: Stand): string {
		const cycle = s.kind === 'bike' || s.kind === 'cargo';
		if (s.kind === 'motorcycle' || (this.inside ? cycle : s.kind === 'bus')) return s.kind;
		return this.inside ? `${s.kind} own` : `${s.kind} ridden`;
	}

	/** Whether the eye is where the head is, and not behind the vehicle. */
	private get inside(): boolean {
		return this.mover.view.zoom < 0.02;
	}

	/** The drone, for as long as the eye has not reached it. */
	private held(time: number): void {
		const { garage, mover: m } = this;
		const d = m.drone;
		const far = d ? Math.hypot(m.cam.x - d.x, m.cam.y - d.y, m.cam.z - d.z) : 0;
		garage.show(HELD.drone, d && far > 0.24 ? 'drone' : '');
		const lets = d?.hand && d.age < LETS_GO;
		garage.show(HELD.palm, lets ? 'palm' : '');
		this.self(d);
		if (!d) return;
		if (lets) this.palm(d);
		pose.x = d.x;
		pose.y = d.y;
		pose.z = d.z;
		pose.fx = Math.sin(d.yaw);
		pose.fy = 0;
		pose.fz = -Math.cos(d.yaw);
		// The body leans to where it goes; the lean is a slope to the east and to the south.
		const ahead = d.leanX * pose.fx + d.leanZ * pose.fz;
		pose.lean = Math.atan(d.leanX * pose.fz - d.leanZ * pose.fx);
		garage.dress(HELD.drone, 0x6e7276, 0.3);
		garage.turn(HELD.drone, 1, 0, (time * 190) % (Math.PI * 2), 0);
		garage.place(HELD.drone, pose, -ahead);
	}

	/** The hand it leaves from: open and still, then it sinks out of sight. */
	private palm(d: Drone): void {
		const { hand } = this;
		if (hand.of !== d) {
			hand.of = d;
			Object.assign(hand.at, { x: d.x, y: d.y - 0.03, z: d.z });
			hand.at.fx = Math.sin(d.yaw);
			hand.at.fz = -Math.cos(d.yaw);
			hand.at.fy = 0.05;
		}
		const sunk = Math.max(d.age - 0.45, 0);
		pose.lean = 0;
		Object.assign(pose, hand.at).y -= sunk * sunk * 0.55;
		this.garage.place(HELD.palm, pose);
	}

	/** Whoever has let it go stays behind with an arm still in the air, and sees it leave. */
	private self(d: Drone | null): void {
		const { garage, hand, mover: m } = this;
		const { x, y, z, fx, fz } = hand.at;
		const [left, ahead] = [x - fx * 0.55, z - fz * 0.55];
		const seen = d?.hand && hand.of === d && Math.hypot(m.cam.x - left, m.cam.z - ahead) > 1.5;
		garage.show(HELD.self, seen ? 'fellow 5' : '');
		if (!seen) return;
		pose.lean = 0;
		Object.assign(pose, hand.at, { x: left, y: y - (EYE - 0.31), z: ahead, fy: 0 });
		garage.place(HELD.self, pose);
	}

	/** The car around the driver, the saddle under the rider, the tram around a passenger. */
	private seated(): void {
		const { garage, mover: m } = this;
		const w = m.way === 'wheel' ? m.wheels : null;
		const make = w && MAKES[w.make];
		const car = w && make!.wheels === 4 && this.inside;
		garage.show(HELD.seat, car ? `cockpit ${w.make}` : '');
		garage.show(HELD.wheel, car ? (w.make === 'bus' ? 'wheel big' : 'wheel') : '');
		const rides = w?.make === 'motorcycle';
		garage.show(HELD.rider, rides && !this.inside ? 'rider' : '');
		garage.show(HELD.needle, w && this.inside && (car || rides) ? 'needle' : '');
		if (w) {
			frameOf(poseOf(w, pose), -w.dip, at);
			if (car) this.steering(w);
			garage.put(HELD.rider, at);
			garage.put(HELD.seat, at);
			garage.put(HELD.needle, this.reading(w).premultiply(at));
		}
		const rider = m.way === 'ride' && this.inside ? m.rider : null;
		const { town, city } = this;
		const seen = { camera: city.camera, air: city.air, kerb: town.space, rides: town.rides };
		this.cars.update(rider, this.now, seen);
	}

	/** The hand of the speedometer in the frame of what one drives. */
	private reading(w: Wheels): Matrix4 {
		const hand = turned.makeRotationZ(handAt(w.v));
		if (w.make !== 'motorcycle') {
			const [x, y, z] = clocksOf(MAKES[w.make], w.make === 'bus');
			const { beside, up, before } = DIAL;
			return hand.premultiply(shifted.makeTranslation(x + beside, y + up, z + before));
		}
		// The clock leans back and turns with the bars.
		const { left, up, ahead } = CLOCK;
		hand.premultiply(shifted.makeRotationX(Math.PI / 4));
		hand.premultiply(shifted.makeTranslation(left, up, ahead - HEAD[2]));
		hand.premultiply(shifted.makeRotationY(-w.steer));
		return hand.premultiply(shifted.makeTranslation(0, 0, HEAD[2]));
	}

	/** The wheel turns 14 times as far as the road wheels do. */
	private steering(w: Wheels): void {
		const { garage } = this;
		const [left, up, ahead] = MAKES[w.make].eye;
		const big = w.make === 'bus';
		shifted.makeTranslation(left, up - (big ? 0.5 : 0.36), ahead + (big ? 0.42 : 0.43));
		// The column is tipped towards the driver, much more so in a bus.
		turned
			.makeRotationX(big ? -0.95 : -0.42)
			.premultiply(shifted)
			.premultiply(at);
		const angle = -w.steer * 14;
		garage.put(HELD.wheel, shifted.makeRotationZ(-angle).premultiply(turned));
	}
}
