// Moving through the city, joined to the city itself: finds what the city has to offer (streets
// that run, rooms that are open, stations), keeps the mover, and draws what they hold or sit in.
import { Group, Matrix4 } from 'three';
import type { City } from '../city';
import type { Part } from '../part';
import type { Baked } from '../parts';
import type { Rooms } from '../rooms';
import { chance } from '../traffic/sim/kinds';
import { BUS_LINES, PLATE_COUNT } from '../traffic/look/paper';
import { clothOf, paintOf } from '../traffic/look/stuff';
import { WALK, type View } from '../zoom';
import type { Wheels } from './drive';
import { poseOf } from './drive';
import type { Drone } from './drone';
import { frameOf, Garage } from './garage';
import { Inside, PLACES } from './inside';
import { INKS, INSIDE } from './paint';
import { Panes } from './panes';
import { MAKES } from './makes';
import { type Mover, newMover, step, type Town } from './mover';
import { Record } from './record';
import { newPose, type Rides } from './ride';
import { roomsOf } from './rooms';
import { Shade } from './shade';
import { type Indoors, Space } from './space';
import { standsOf } from './stands';
import type { Street } from './street';
import { newTouch } from './solids';
import { EYE } from './walk';
import { clocksOf, DIAL } from './things/cockpit';
import { handAt } from './things/dial';
import { CLOCK, HEAD } from './things/motorcycle';
import type { Cam, Wish } from './wish';
import { lampsOf, type Stand, yardOf } from './yard';

/** What a part of the city may bring for whoever moves. */
export type Offers = { street?: Street; rides?: Rides; indoors?: Indoors };
/** The city as far as it is open to us; what is missing is done without. */
type Open = {
	kit?: { baked: Baked };
	rooms?: Rooms;
	/** The stations: floors to walk on, and the trains that stop there. */
	under?: { floors: Indoors; rides: Rides };
	parts?: readonly (Part & Offers)[];
};

/** Things in the garage that are not parked: what the mover holds or sits in. */
const HELD = {
	drone: 0,
	seat: 1,
	wheel: 2,
	hands: 3,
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
/** Seconds after which the hand of a drone's pilot is out of the picture. */
const LETS_GO = 1.5;

const pose = newPose();
const at = new Matrix4();
const turned = new Matrix4();
const shifted = new Matrix4();
const near = newTouch();

export class Moving {
	readonly mover: Mover;
	readonly town: Town;
	readonly record = new Record();
	/** It hangs in the scene itself: what one holds stays in sight where the city rests. */
	readonly object = new Group();
	private readonly garage: Garage;
	private readonly cars: Inside;
	private readonly panes = new Panes();
	private readonly shade = new Shade();
	private readonly stands: Stand[];
	/** Where the last drone left the hand. */
	private readonly hand = { of: null as Drone | null, at: newPose() };
	private now = 0;

	constructor(
		private readonly city: City,
		view: View
	) {
		const { kit, rooms, under, parts = [] } = city as unknown as Open;
		const list = city.walls?.list ?? [];
		const space = new Space(city.height, list, kit?.baked);
		if (rooms) space.rooms.push(roomsOf(rooms, city.height));
		if (under) space.rooms.push(under.floors);
		for (const { indoors } of parts) if (indoors) space.rooms.push(indoors);
		this.stands = standsOf(space, kit?.baked);
		this.garage = new Garage(FIRST + this.stands.length);
		this.cars = new Inside(this.garage, HELD.inside);
		this.stands.forEach((s, i) => this.shelve(s, i));
		for (const id of [HELD.palm, HELD.self]) this.garage.dress(id, clothOf(0.05), DARK);
		for (const id of [HELD.seat, HELD.wheel, HELD.hands, HELD.needle]) {
			this.garage.turn(id, INSIDE, 0, 0, 0);
			this.garage.write(id, INKS);
			this.garage.dress(id, clothOf(0.05), DARK);
		}
		this.garage.write(HELD.rider, INKS);
		this.garage.dress(HELD.rider, clothOf(0.05), DARK);
		const yard = yardOf(this.stands, (i, w, lit) => this.driven(i, w, lit));
		const street = parts.find((p) => p.street)?.street;
		const rides = [...parts.flatMap((p) => p.rides ?? []), ...(under ? [under.rides] : [])];
		this.town = {
			space,
			...{ walls: city.walls, air: city.air, street },
			rides: street ? [street, ...rides] : rides,
			yards: street ? [yard, street] : [yard]
		};
		this.mover = newMover(view);
		this.object.add(this.garage.mesh, this.panes.object, this.shade.mesh);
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
		const { city, town, mover } = this;
		town.air = city.air;
		town.walls = city.walls;
		this.now = time;
		const cam = step(mover, wish, dt, time, town);
		this.record.note(cam, dt);
		return cam;
	}

	/** How close the picture may begin: at arm's length in a seat, and beside a wall. */
	get lens(): number {
		const { mover: m, town } = this;
		if (m.way !== 'foot') return 0.1;
		if (m.view.zoom >= WALK) return 0.3;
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
		this.shade.update(m.way === 'foot' && this.inside ? m.walker : null);
		city.camera.userData.dry = this.dry;
		garage.send(2.2 + 1.8 * (1 - city.air.night));
	}

	/** Metres around the eye where no rain falls and no snow: in a car, under a roof. */
	private get dry(): number {
		const { mover: m, town } = this;
		const { x, y, z } = m.cam;
		if (m.way !== 'foot' && m.way !== 'drone' && this.inside)
			return m.way === 'ride' ? 4 : MAKES[m.wheels!.make].wheels === 4 ? 1.7 : 0;
		return m.view.zoom < WALK && town.space.under(x, y - 1.6, z) ? 9 : 0;
	}

	/** One's own arms from the saddle, the whole rider once the eye is behind; a bus without glass. */
	private own(s: Stand): string {
		if (s.kind === 'motorcycle' || (s.kind === 'bus' && !this.inside)) return s.kind;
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
		garage.show(HELD.hands, car ? (w.make === 'bus' ? 'hands big' : 'hands') : '');
		const rides = w?.make === 'motorcycle';
		garage.show(HELD.rider, rides ? (this.inside ? 'rider own' : 'rider') : '');
		garage.show(HELD.needle, w && this.inside && (car || rides) ? 'needle' : '');
		if (w) {
			frameOf(poseOf(w, pose), -w.dip, at);
			if (car) this.steering(w);
			garage.put(HELD.rider, at);
			garage.put(HELD.seat, at);
			garage.put(HELD.needle, this.reading(w).premultiply(at));
		}
		this.cars.update(m.way === 'ride' && this.inside ? m.rider : null, this.now);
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

	/** The wheel turns 14 times as far as the road wheels do, and hands follow only a little. */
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
		const held = Math.max(-1.1, Math.min(1.1, angle));
		garage.put(HELD.hands, shifted.makeRotationZ(-held).premultiply(turned));
	}
}
