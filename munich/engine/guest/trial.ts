// Takes a walker on journeys and watches them: whether the picture ever jumps, whether they stay
// inside while it brakes and turns, and where they come out.
import { inward, newPose } from '../move/ride';
import { newWish, swing, type Wish } from '../move/wish';
import { roomOf } from './aboard';
import { outOf } from './offer';
import { newTraveller, type Town, travel, type Traveller } from './travel';

export type Seen = {
	/** The worst jump of the eye beyond even motion, metres; and of its turning, radians. */
	jump: number;
	/** The second of that jump. */
	at: number;
	twist: number;
	/** What went wrong inside: an eye outside the shell, a climb through a shut door. */
	wrong: string[];
	/** Where the feet came down, each time somebody got out. */
	feet: { x: number; y: number; z: number }[];
	/** Every kind ridden, in order. */
	kinds: string[];
};

const pose = newPose();
const eye = { x: 0, y: 0, z: 0 };

export class Trial {
	readonly t: Traveller;
	readonly seen: Seen = { jump: 0, at: 0, twist: 0, wrong: [], feet: [], kinds: [] };
	private readonly wish = newWish();
	/** Steps since the one zoom has moved the eye: its pace is a matter of move/. */
	private still = 0;
	private readonly last = [0, 0, 0, 0];
	private readonly way = [0, 0, 0];
	private steps = 0;
	private before = 0;
	/** Metres of the eye outside the door it climbs through. */
	private beyond: number | null = null;

	constructor(
		readonly town: Town,
		public time: number,
		at: { x: number; y: number; z: number; yaw: number },
		/** Seconds of a step; longer ones do while nothing is watched closely. */
		public dt = 1 / 30
	) {
		this.t = newTraveller({ x: at.x, z: at.z, zoom: 0, yaw: at.yaw, tilt: 0 });
		Object.assign(this.t.m.walker, { x: at.x, y: at.y, z: at.z, soft: at.y, yaw: at.yaw });
	}

	/** One step with a wish. */
	step(change: Partial<Wish> = {}): void {
		const { t, wish, town, dt } = this;
		Object.assign(wish, newWish(), change);
		const was = t.on;
		this.time += dt;
		const cam = travel(t, wish, dt, this.time, town);
		if (t.on && t.on !== was) this.seen.kinds.push(t.on.ride.kind);
		if (was && !t.on) this.seen.feet.push({ x: t.m.walker.x, y: t.m.walker.y, z: t.m.walker.z });
		this.watch(cam.x, cam.y, cam.z, cam.yaw);
		if (t.on) this.inside();
	}

	go(seconds: number, change: Partial<Wish> = {}): this {
		for (let i = 0; i < seconds / this.dt; i++) this.step(change);
		return this;
	}

	/** Goes on until something is so; false when it is not after `most` seconds. */
	until(done: () => boolean, most: number, change: Partial<Wish> = {}): boolean {
		for (let i = 0; i < most / this.dt; i++) {
			if (done()) return true;
			this.step(change);
		}
		return done();
	}

	/** Out over the roofs with the one zoom from wherever one sits, and back; true once seen. */
	peeks(since: number): boolean {
		const { m } = this.t;
		if (since > 1 && since < 4) m.aim = 0.2;
		else if (since < 5) m.aim = 0;
		return m.view.zoom > 0.15 && !!this.t.on;
	}

	press(): this {
		this.step({ act: true });
		return this;
	}

	private watch(x: number, y: number, z: number, yaw: number): void {
		const { last, way, seen } = this;
		const went = [x - last[0]!, y - last[1]!, z - last[2]!];
		const jolt = Math.hypot(went[0]! - way[0]!, went[1]! - way[1]!, went[2]! - way[2]!);
		const { m } = this.t;
		this.still = m.view.zoom || m.aim ? 0 : this.still + 1;
		if (this.steps++ > 2 && this.still > 1 && this.dt < 0.05 && this.before === this.dt) {
			if (jolt > seen.jump) seen.at = this.time;
			seen.jump = Math.max(seen.jump, jolt);
			seen.twist = Math.max(seen.twist, Math.abs(swing(last[3]!, yaw)));
		}
		this.before = this.dt;
		[way[0], way[1], way[2]] = went as [number, number, number];
		[last[0], last[1], last[2], last[3]] = [x, y, z, yaw];
	}

	/** Whether the eye is inside, and passes the shell only where a door is open. */
	private inside(): void {
		const { t, time, seen } = this;
		const p = t.on!;
		if (t.m.view.zoom > 1e-3 || t.m.glide < 1) return;
		p.ride.pose(time, p.body, pose);
		const { cam } = t.m;
		inward(pose, cam.x, cam.y, cam.z, eye);
		const room = roomOf(p);
		const say = (what: string) => {
			if (seen.wrong.length < 6 && !seen.wrong.includes(what)) seen.wrong.push(what);
		};
		if (!p.climb) {
			this.beyond = null;
			// A gangway is a little longer than the body it belongs to.
			const on = eye.z > 0 ? room.open.front : room.open.back;
			const end = room.length / 2 + (on ? 0.6 : 0.05);
			if (Math.abs(eye.x) > room.width / 2 || Math.abs(eye.z) > end)
				say(`${p.ride.kind}: eye outside at ${eye.x.toFixed(2)}, ${eye.z.toFixed(2)}`);
			return;
		}
		const door = room.doors[p.door]!;
		const turn = outOf(door);
		const [dl, da] = [eye.x - door.at[0], eye.z - door.at[2]];
		// Only who really goes through it, not somebody who turns back on the sill.
		const beyond = dl * Math.sin(turn) + da * Math.cos(turn);
		const before = this.beyond;
		this.beyond = beyond;
		if (before === null || before * beyond > 0) return;
		const along = Math.abs(da * Math.sin(turn) - dl * Math.cos(turn));
		if (along > door.wide / 2) say(`${p.ride.kind}: ${along.toFixed(2)} beside its door`);
		if (door.high !== undefined && eye.y > door.at[1] + door.high)
			say(`${p.ride.kind}: head through the upper edge`);
		if (!p.ride.open) {
			const trip = { line: '', to: '', stop: '', speed: 0, doors: 0, side: 0 as const };
			p.ride.trip(time, trip);
			if (trip.doors < 0.4) say(`${p.ride.kind}: through a door ${trip.doors.toFixed(2)} open`);
		}
	}
}
