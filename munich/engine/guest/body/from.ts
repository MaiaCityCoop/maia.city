// From the walker to the body: reads what somebody is doing in the city, on foot, at a wheel or as a
// guest, and says it in the body's own words (doing.ts). It keeps nothing but what hands need to
// remember, and changes nothing of the walker.
import { MAKES } from '../../move/makes';
import { poseOf } from '../../move/drive';
import { headingOf, inward, newPose, newTrip, outward } from '../../move/ride';
import { clamp, swing } from '../../move/wish';
import { type Passenger, placeOf, roomOf } from '../aboard';
import type { Offer, Offers, Room } from '../offer';
import type { Traveller } from '../travel';
import type { Doing } from './doing';
import type { Spot } from './glance';
import { type Feet, grasp, MANNERS, oarsOf, put } from './manners';
import { drives } from './wheel';

/** A place on a rail within reach, and the way it runs. */
export type Rail = { x: number; y: number; z: number; wayX: number; wayY: number; wayZ: number };
/** The ground as far as feet and hands need it: move/space.ts has the floor. */
export type Ground = {
	floor(x: number, y: number, z: number): number;
	/** The rail nearest to a place, if one is within half a metre of it. */
	rail?(x: number, y: number, z: number, out: Rail): boolean;
};

type V3 = [number, number, number];
/** From a seat to the eyes of whoever sits on it. */
const SITS = 0.76;
/** Metres from the middle of the body in which a pole is taken, and in which it is kept. */
const TAKES = 0.62;
const KEEPS = 0.74;
/** The speed from which somebody who stands wants to hold on, and the push. */
const RIDES = 1;
const PUSHED = 0.35;
/** Metres from the floor to the button on a pole. */
const BUTTON = 1.14;
/** Bars overhead are counted from here, poles from 0. */
const BAR = 90;

/** Seconds a finger stays on the button; and from when to when one waves after a driver. */
const PRESSES = 1.1;
const WAVES = [1, 3.4] as const;
/** Kinds with a person at the wheel or the oars who can be waved to. */
const WAVED = new Set(['car', 'van', 'rickshaw', 'motorcycle', 'bicycle', 'rowboat', 'pedalo']);

/** What runs with a roof and lamps over its guests. */
const LINES = new Set(['tram', 'bus', 'ubahn', 'sbahn', 'train']);

const trip = newTrip();
const [at, way]: [V3, V3] = [
	[0, 0, 0],
	[0, 1, 0]
];
const none = (): number => 0;
const lift = newPose();
const spot = { x: 0, y: 0, z: 0 };
const here = { x: 0, y: 0, z: 0 };
const rail: Rail = { x: 0, y: 0, z: 0, wayX: 0, wayY: 0, wayZ: 0 };

export class Tells {
	private readonly feet: Feet = [
		[0, 0, 0],
		[0, 0, 0]
	];
	private readonly seat = { at: [0, 0, 0] as V3, face: 0, high: 0, feet: null as Feet | null };
	/** The pole a hand has, or -1, and which hand. */
	private pole = -1;
	private side: 0 | 1 = 0;
	/** Where along the bar under the ceiling it holds. */
	private bar = 0;
	/** The ride one was on last, and until when; and the second one asked it to stop. */
	readonly last = { kind: '', time: -99 };
	private asked = false;
	private pressed = -99;
	private names = new Map<Offer, string[]>();
	private room: Room | null = null;
	private readonly near: Offer[] = [];
	private readonly mark: Spot = { x: 0, y: 0, z: 0 };

	/** The way a rower's back swings, clockwise from north. */
	face = 0;

	constructor(
		readonly doing: Doing,
		private ground: Ground = { floor: none }
	) {}

	/**
	 * Whether the eye is in the head now, so that there is a body to see. Called once the camera is
	 * where the picture will be taken from.
	 */
	tell(t: Traveller, time: number, ground?: Ground): boolean {
		const { m, on } = t;
		const { doing: d } = this;
		if (ground) this.ground = ground;
		if (m.view.zoom > 0.004 || (m.way !== 'foot' && m.way !== 'wheel' && !on)) return false;
		Object.assign(d.eye, m.cam);
		d.steps = -1;
		d.roof = 0;
		d.sits = null;
		d.goLeft = d.goAhead = d.pushLeft = d.pushAhead = 0;
		d.hands[0].does = d.hands[1].does = 'hang';
		if (t.asked && !this.asked) this.pressed = time;
		this.asked = t.asked;
		if (on) {
			this.last.kind = placeOf(on)?.works ? '' : on.ride.kind;
			this.last.time = time;
			this.rides(on, time);
		} else if (m.way === 'wheel' && m.wheels) this.wheel(t);
		else this.walks(t, time);
		return true;
	}

	private walks(t: Traveller, time: number): void {
		const { doing: d } = this;
		const w = t.m.walker;
		d.on = '';
		Object.assign(d.floor, { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, lean: 0 });
		d.up = this.street;
		d.left = -w.x;
		d.ahead = -w.z;
		d.goLeft = -w.vx;
		d.goAhead = -w.vz;
		d.steps = w.steps;
		// Whoever wants a lift faces what comes: the road is on their right, and so is the thumb.
		const since = time - this.last.time;
		// The hand sinks as soon as somebody has stopped and the door is open.
		if (t.hand >= 0 && t.say.does !== 'board') d.hands[0].does = 'thumb';
		else if (since < WAVES[1]) {
			const stays = Math.hypot(w.vx, w.vz) < 0.5;
			if (since > WAVES[0] && stays && WAVED.has(this.last.kind)) d.hands[0].does = 'wave';
		} else this.rails(w);
	}
	/** Beside steps with a rail a hand lies on it and slides along, the nearer one. */
	private rails({ x, y, z }: { x: number; y: number; z: number }): void {
		if (!this.ground.rail?.(x, y, z, rail)) return;
		const { eye, hands } = this.doing;
		const [dx, dz] = [rail.x - x, rail.z - z];
		// A little ahead of the hip, whichever way the rail is told to run.
		const on = rail.wayX * Math.sin(eye.yaw) - rail.wayZ * Math.cos(eye.yaw) < 0 ? -0.15 : 0.15;
		put(at, -rail.x - rail.wayX * on, rail.y + rail.wayY * on, -rail.z - rail.wayZ * on);
		put(way, -rail.wayX, rail.wayY, -rail.wayZ);
		// Out of the top of the rail, square to the way it runs.
		const [wx, wy, wz] = way;
		const flat = Math.hypot(wx, wz) || 1;
		put(way, (-wx * wy) / flat, flat, (-wz * wy) / flat);
		const right = dx * Math.cos(eye.yaw) + dz * Math.sin(eye.yaw) > 0;
		grasp(hands[right ? 0 : 1], 'rest', 7, at, way, 0.021);
	}
	private readonly street = (left: number, ahead: number): number =>
		this.ground.floor(-left, this.doing.eye.y - 1.3, -ahead);

	private wheel(t: Traveller): void {
		const { doing: d, seat } = this;
		const w = t.m.wheels!;
		d.on = 'wheel';
		poseOf(w, d.floor);
		d.up = none;
		d.roof = MAKES[w.make].wheels === 4 ? 1 : 0;
		d.sits = seat;
		seat.feet = this.feet;
		d.pushAhead = w.pushAhead;
		d.pushLeft = -w.pushSide;
		drives(d, seat, this.feet, w, MAKES[w.make]);
		d.left = seat.at[0];
		d.ahead = seat.at[2];
	}

	private name({ ride, body }: Passenger): string {
		let names = this.names.get(ride);
		if (!names) this.names.set(ride, (names = ride.cabins.map((_, i) => `${ride.id} ${i}`)));
		return names[body]!;
	}

	private rides(p: Passenger, time: number): void {
		const { doing: d } = this;
		d.on = this.name(p);
		p.ride.pose(time, p.body, d.floor);
		const room = (this.room = roomOf(p));
		d.up = this.inside;
		d.roof =
			LINES.has(p.ride.kind) || p.ride.kind === 'bench'
				? 2
				: p.ride.kind === 'car' || p.ride.kind === 'van'
					? 1
					: 0;
		d.left = p.left;
		d.ahead = p.ahead;
		d.goLeft = p.goLeft;
		d.goAhead = p.goAhead;
		d.pushLeft = p.pushLeft;
		d.pushAhead = p.pushAhead;
		const place = placeOf(p);
		if (p.climb) {
			// The feet go where the head goes; one sits for the second half of the way in.
			inward(d.floor, d.eye.x, d.eye.y, d.eye.z, spot);
			d.left = spot.x;
			d.ahead = spot.z;
			const { t, lasts, leaves } = p.climb;
			if (!place?.sit || (leaves ? t > 0.4 * lasts : t < 0.6 * lasts)) return;
		}
		if (place?.sit) {
			this.sits(p, time);
			return;
		}
		p.ride.trip(time, trip);
		if (p.climb) return;
		this.stands(p, room);
		if (time - this.pressed < PRESSES) this.presses(p, room);
	}

	/** The button that asks a tram to stop is on the pole one holds, for the other hand. */
	private presses(p: Passenger, { floor }: Room): void {
		if (this.pole < 0 || this.pole >= BAR) return;
		const far = Math.hypot(p.left - at[0], p.ahead - at[2]) || 1;
		put(way, (p.left - at[0]) / far, 0, (p.ahead - at[2]) / far);
		put(at, at[0] + way[0] * 0.045, floor.up + BUTTON, at[2] + way[2] * 0.045);
		grasp(this.doing.hands[1 - this.side]!, 'press', 60 + this.pole, at, way);
	}

	private sits(p: Passenger, time: number): void {
		const { doing: d, seat, feet } = this;
		const place = placeOf(p)!;
		for (let k = 0; k < 3; k++) seat.at[k] = place.at[k]!;
		seat.face = place.face;
		seat.high = Math.max((place.eye ?? 1.2) - SITS, 0);
		seat.feet = null;
		d.sits = seat;
		MANNERS[p.ride.kind]?.(d, place, p, time, feet);
	}

	/** Inside: the floor; over the sill: whatever is outside. */
	private readonly inside = (left: number, ahead: number): number => {
		const { width, length, floor } = this.room!;
		if (Math.abs(left) < width / 2 && Math.abs(ahead) < length / 2) return floor.up;
		const { floor: pose, eye } = this.doing;
		outward(pose, left, 0, ahead, here);
		return this.ground.floor(here.x, eye.y - 1.3, here.z) - pose.y;
	};

	/**
	 * Whoever stands in something that moves takes the nearest pole with the nearer hand, and lets go
	 * to walk on. Poles stand where move/room/doors.ts draws them: two to a door.
	 */
	private stands(p: Passenger, room: Room): void {
		const { doing: d } = this;
		if (Math.hypot(p.goLeft, p.goAhead) > 0.45) {
			this.pole = -1;
			return;
		}
		const wants =
			trip.speed > RIDES || Math.hypot(p.pushLeft, p.pushAhead) > PUSHED || this.pole >= 0;
		let [best, far] = [-1, TAKES];
		const x = room.floor.half - 0.72;
		for (let i = 0; i < room.doors.length * 2 && wants; i++) {
			const door = room.doors[i >> 1]!;
			const z = door.at[2] + (i % 2 ? 1 : -1) * (door.wide / 2 + 0.05);
			const gap = Math.hypot(door.side * x - p.left, z - p.ahead);
			if (gap < (i === this.pole ? KEEPS : far) && gap > 0.12) {
				[best, far] = [i, i === this.pole ? 0 : gap];
				at[0] = door.side * x;
				at[2] = z;
			}
		}
		if (best < 0) {
			this.overhead(p, room, wants);
			return;
		}
		const gazes = swing(headingOf(d.floor), d.eye.yaw);
		if (best !== this.pole) {
			// How far the pole is to the right of the way one looks.
			const right = -(at[0] - p.left) * Math.cos(gazes) - (at[2] - p.ahead) * Math.sin(gazes);
			this.side = right > -0.04 ? 0 : 1;
			this.pole = best;
		}
		at[1] = room.floor.up + clamp(p.tall * 0.8, 1, 1.4);
		put(way, 0, 1, 0);
		grasp(d.hands[this.side], 'hold', 41 + best, at, way, 0.017);
	}

	/** No pole near: one of the two bars under the ceiling, a little ahead of whoever is pushed. */
	private overhead(p: Passenger, { floor }: Room, wants: boolean): void {
		const { doing: d } = this;
		const side = p.left > 0 ? 1 : -1;
		const up = floor.ceiling - 0.32;
		const near = Math.abs(side * 0.5 - p.left) < 0.5 && up - floor.up < 2.05;
		if (!wants || floor.half < 0.6 || !near) {
			this.pole = -1;
			return;
		}
		const id = BAR + (side > 0 ? 1 : 0);
		if (this.pole !== id || Math.abs(this.bar - p.ahead) > 0.5) {
			this.pole = id;
			const right = side * 0.5 - p.left;
			this.bar = p.ahead + 0.2 * Math.cos(p.yaw);
			this.side = -right * Math.cos(p.yaw) > -0.04 ? 0 : 1;
		}
		put(at, side * 0.5, up, this.bar);
		put(way, 0, 0, 1);
		grasp(d.hands[this.side], 'hold', 41 + id, at, way, 0.015);
	}

	/**
	 * How far the back brings a rower's head ahead of the bench now: play/boats/ride/boating.ts has
	 * the same swing for those who row there. Asked before the camera is placed.
	 */
	leans(t: Traveller, time: number): number {
		const p = t.on;
		const place = p && placeOf(p);
		if (!place?.works || p!.climb || p!.ride.kind !== 'rowboat') return 0;
		p!.ride.pose(time, p!.body, lift);
		this.face = headingOf(lift) - place.face;
		const [a, b] = oarsOf(p!, time);
		return 0.27 * clamp(((a.sweep + b.sweep) / 2 + 0.62) / 1.36, 0, 1) - 0.02;
	}

	/** What is worth a look: the one that has seen the thumb and stops. */
	matters(t: Traveller, time: number, offers: readonly Offers[]): Spot | null {
		if (t.hand < 0 || t.on) return null;
		const { x, y, z } = t.m.cam;
		for (const offer of offers) {
			const n = offer.near(time, x, y, z, 60, this.near);
			for (let i = 0; i < n; i++) {
				const ride = this.near[i]! as Offer & { phase?: string };
				if (ride.phase !== 'comes' && ride.phase !== 'stands') continue;
				if (!ride.pose(time, 0, lift)) continue;
				Object.assign(this.mark, { x: lift.x, y: lift.y + 1.1, z: lift.z });
				return this.mark;
			}
		}
		return null;
	}
}
