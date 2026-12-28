// Goes on a journey with a walker and looks at their hands and feet, without drawing anything.
import { Matrix4, type Vector3 } from 'three';
import { airFor } from '../../air';
import { groundAt, LEVEL } from '../../lake/place';
import { TRAM_CABINS } from '../../move/cabins';
import { type Cabin, newPose, outward, type Pose, type Trip } from '../../move/ride';
import { Space } from '../../move/space';
import { newWish, type Wish } from '../../move/wish';
// Whoever is watched alone, without a city, still walks among all that is solid in it.
import '../../solid/register';
import { type Stand, yardOf } from '../../move/yard';
import { Fleet } from '../../play/boats/lake/fleet';
import { Boating } from '../../play/boats/ride/boating';
import { DAY, sunAt } from '../../sun';
import { board, passengerCam, rideOn } from '../aboard';
import { TAKERS } from '../kinds/road';
import { Hire } from '../kinds/water/hire';
import { jetty, wet } from '../kinds/water/shore';
import type { Offer, Offers } from '../offer';
import { newTraveller, type Town } from '../travel';
import { Trial } from '../trial';
import { PALM, PER_SIDE, WRIST } from './bones';
import { Bones } from './figure';
import { Follow } from './follow';
import { DEEP } from './hand/holds';

const back = new Matrix4();

export class Watch {
	readonly go: Trial;
	readonly own = new Follow();
	readonly bones = new Bones();
	/** Frames in which there was a body to see. */
	seen = 0;

	constructor(
		readonly town: Town,
		time: number,
		at: { x: number; y: number; z: number; yaw: number },
		readonly dt = 1 / 30
	) {
		this.go = new Trial(town, time, at, dt);
	}

	step(wish: Partial<Wish> = {}): boolean {
		const { go, own, town, dt } = this;
		go.step(wish);
		const figure = own.step(go.t, go.time, dt, town);
		if (!figure) return false;
		this.seen++;
		this.bones.pose(figure);
		return true;
	}

	for(seconds: number, wish: Partial<Wish> = {}, each?: () => void): this {
		for (let i = 0; i < seconds / this.dt; i++) {
			this.step(i ? { ...wish, act: false } : wish);
			each?.();
		}
		return this;
	}

	/** The middle of what a closed hand holds, `r` metres thick, in the frame of the floor: left, up, ahead. */
	held(s: 0 | 1, r: number, out: Vector3): Vector3 {
		// In the hand: 80 mm from the wrist and as deep as the palm's flesh and the thing itself.
		out.set((WRIST[0] - DEEP / 1000 - r) * (s ? -1 : 1), WRIST[1] - 0.08, WRIST[2]);
		out.applyMatrix4(this.bones.list[PALM + s * PER_SIDE]!).applyMatrix4(this.own.state.world);
		out.applyMatrix4(back.copy(this.own.doing.frame()).invert());
		return out.set(-out.x, out.y, -out.z);
	}
}

const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));

/** From the jetty into a free boat of the hire, on the bench and ready to push off. */
export function inBoat(kind: 'rowboat' | 'pedalo') {
	const space = new Space(groundAt, []);
	space.rooms.push(jetty);
	const boating = new Boating(new Fleet());
	boating.out = 20;
	const { own, offers } = new Hire(boating, false);
	const boat = own.boats.find((b) => b.kind === kind && !own.absent(b.berthNo))!;
	const [pose, at] = [newPose(), { x: 0, y: 0, z: 0 }];
	boat.pose(0, 0, pose);
	const { stern, yaw } = boat.berth;
	outward(pose, 0, 0.45, stern ? -2.95 : 2.7, at);
	at.y = Math.max(groundAt(at.x, at.z), LEVEL + 0.45);
	const town = { ...{ space, air, offers, yards: [] }, wet };
	const watch = new Watch(town, 0, { ...at, yaw: yaw + (stern ? 0 : Math.PI) });
	watch.for(0.2).for(3.4, { act: true });
	return { watch, boating, boat };
}

/** A tram of one car that stands, runs from second 4 and brakes from second 10. */
const lineWith = (cabin: Cabin): Offer => ({
	...{ id: 'tram 1', kind: 'tram' as const, cabins: [cabin] },
	pose(time: number, _body: number, out: Pose) {
		const run = (t: number) => Math.max(t, 0) ** 2 / 2;
		const z = -(run(time - 4) - run(time - 10) - run(time - 10) + run(time - 16));
		return !!Object.assign(out, { x: 0, y: 0, z, fx: 0, fy: 0, fz: -1, lean: 0 });
	},
	tell: () => {},
	trip: (time: number, out: Trip) => {
		const speed = time < 4 ? 0 : time < 10 ? time - 4 : Math.max(16 - time, 0);
		Object.assign(out, { speed, doors: time < 3.5 ? 1 : 0, side: 0 });
	}
});

/** Through the door of that tram, two seconds before it leaves; when it is full nobody finds a seat. */
export function inTram(full = false) {
	const { power } = TRAM_CABINS;
	const cabin: Cabin = { ...power, seats: power.seats.filter((s) => !full || !s.sit) };
	const ride = lineWith(cabin);
	const near: Offers['near'] = (_time, _x, _y, _z, _r, out) => {
		out[0] = ride;
		return 1;
	};
	const town = {
		space: new Space(() => 0, [], undefined, []),
		air,
		offers: [{ to() {}, near }],
		yards: []
	};
	const at = { x: 2.4, y: 0, z: -cabin.doors[0]!.at[2], yaw: -Math.PI / 2 };
	const watch = new Watch(town, 0, at);
	watch.for(0.3).for(2, { act: true });
	return { watch, cabin };
}

/** Seated for a second in everything the street gives lifts with: what the hands hold, and where. */
export function onSeats(each: (kind: string, own: Follow, bones: Bones) => void): void {
	for (const taker of TAKERS) {
		const pose = (_t: number, _b: number, out: Pose) => !!Object.assign(out, newPose());
		const ride: Offer = {
			...{ id: taker.kind, kind: taker.kind, cabins: [taker.room(taker.from[0]!)], pose },
			trip: () => {}
		};
		const t = newTraveller({ x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 });
		const own = new Follow();
		const bones = new Bones();
		const town = { space: { floor: () => 0 }, offers: [] };
		const p = (t.on = board(ride, 0, 0, t.m.cam, 0));
		p.climb = null;
		for (let time = 0; time < 1.5; time += 1 / 30) {
			rideOn(p, newWish(), 1 / 30, time);
			passengerCam(p, time, t.m.cam);
			bones.pose(own.step(t, time, 1 / 30, town)!);
		}
		each(taker.kind, own, bones);
	}
}

/** At the wheel or in the saddle of something that stood in a street, two seconds down the road. */
export function onWheels(kind: Stand['kind']): Watch {
	const yard = yardOf([{ ...newPose(), fz: -1, kind }], () => {});
	const town = { space: new Space(() => 0, [], undefined, []), air, offers: [], yards: [yard] };
	const watch = new Watch(town, 0, { x: 1, y: 0, z: 0.3, yaw: -1.2 });
	return watch.for(0.5).for(1, { act: true }).for(2, { ahead: 1 });
}
