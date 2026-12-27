// Where somebody could stop for a hand held out: a free kerb close by, with a pavement beside the
// door.
import { newPose } from '../move/ride';
import type { Kind } from '../traffic/sim/kinds';
import type { Body } from './crowd';
import { type Halt, type Kerb, slant } from './kerb';
import { TAKERS } from './kinds/road';
import type { Taker } from './kinds/taker';
import { type Foot, landing, type Outside } from './landing';
import type { Lift } from './lift';
import { bodyAt } from './route';
import { slab, under } from './slab';
import { towards } from './ways';

/** Metres before and behind the walker at which a car may come to stand, best first. */
const BESIDE = [0, 1.6, -1.6, 3.4, 5.4, -3.2, 7.6, 10];

/** Metres one has to have driven before one can turn in at a kerb for somebody. */
const COMES = 50;

const pose = newPose();
const foot: Foot = { x: 0, y: 0, z: 0 };
const box = slab();

export class Places {
	private readonly stood = { x: 1e9, z: 1e9, may: false };
	private readonly before = new Map<number, number>();

	constructor(
		private readonly kerb: Kerb,
		private readonly ground: Outside
	) {}

	/** Whether somebody could stop for a hand held out here. Asked again after every hand's breadth:
	 * whoever comes to rest at a kerb must not hear what was true some steps before it. */
	beside(at: Foot): boolean {
		const { stood } = this;
		if (Math.hypot(at.x - stood.x, at.z - stood.z) < 0.1) return stood.may;
		stood.x = at.x;
		stood.z = at.z;
		stood.may = TAKERS.some((taker) => this.halts(taker, taker.from[0]!, at).length > 0);
		return stood.may;
	}

	/** Where a body can come to stand beside somebody, the best two places first. */
	halts(taker: Taker, make: Kind, at: Foot): Halt[] {
		const body = taker.body(make);
		const by = this.kerb.beside(at.x, at.z, body.use);
		const out: Halt[] = [];
		if (!by) return out;
		const door = taker.room(make).doors[0]!;
		for (const more of BESIDE) {
			const s = by.s + body.length / 2 - door.at[2] + more;
			const off = this.kerb.allows(by.path, s, body, body.width, body.use);
			const halt = off === null ? null : { path: by.path, s, off };
			if (!halt || !this.steps(halt, taker, make) || !this.reached(halt, body)) continue;
			if (out.push(halt) === 2) break;
		}
		return out;
	}

	/** Whether the door of whoever stops there opens right before somebody, with no way to walk. */
	atHand(taker: Taker, make: Kind, at: Foot): boolean {
		const body = taker.body(make);
		const by = this.kerb.beside(at.x, at.z, body.use);
		const halt = this.halts(taker, make, at)[0];
		if (!by || !halt) return false;
		const door = halt.s - body.length / 2 + taker.room(make).doors[0]!.at[2];
		return Math.abs(door - by.s) < 1.7;
	}

	/** A place to let somebody out with the front at `s`; in the lane for whoever has asked long. */
	lets({ body, taker, make }: Lift, path: number, s: number, late: boolean): Halt | null {
		const at = [path, s, body, body.width, body.use] as const;
		const off = this.kerb.allows(...at) ?? (late ? this.kerb.pauses(...at) : null);
		if (off === null || !this.steps({ path, s, off }, taker, make, late)) return null;
		return { path, s, off };
	}

	/** Whether one gets there from the lane and out again past the cars that are parked before and
	 * behind it. Whoever holds out a hand elsewhere waits for ever. */
	private reached({ path, s, off }: Halt, body: Body): boolean {
		if (this.leads(path, body.use) + s < COMES) return false;
		const long = slant(off);
		if (!long) return true;
		const { kerb } = this;
		const [axles, route] = [body.nose + body.base, { paths: [path], from: [0], upto: 0 }];
		const last = kerb.plan.paths.length[path]!;
		for (const back of [false, true]) {
			const from = back ? s - body.nose : s - axles - long;
			const shift = { from, long, wide: off, back };
			for (let by = 1; by < axles + long; by += 1) {
				const u = back ? s + by : s - by;
				// Round the next corner it is on a lane of its own again.
				if (u > last) break;
				bodyAt(kerb.plan, route, u, body, shift, pose);
				if (kerb.touches(under(pose, body, box))) return false;
			}
		}
		return true;
	}

	/** Metres of street that lead to the beginning of a lane, as far as they matter: some lanes begin
	 * at a yard or a dead end, and nobody ever comes along there. */
	private leads(path: number, use: number): number {
		const key = path * 4 + use;
		let far = this.before.get(key);
		if (far === undefined) {
			far = Math.max(...towards(this.kerb.plan, path, use, COMES).map(({ at }) => at));
			this.before.set(key, far);
		}
		return far;
	}

	/** Whether there is a pavement beside the door of a body that stands at a halt. */
	steps(halt: Halt, taker: Taker, make: Kind, any = false): boolean {
		const body = taker.body(make);
		const route = { paths: [halt.path], from: [0], upto: 0 };
		const shift = { from: -1, long: 1, wide: halt.off, back: false };
		bodyAt(this.kerb.plan, route, halt.s, body, shift, pose);
		return this.door(pose, taker, make, any);
	}

	/** The same for a body that stands anywhere; `any` door will do for whoever has waited long. */
	door(at: typeof pose, taker: Taker, make: Kind, any = false): boolean {
		const room = taker.room(make);
		const { space } = this.ground;
		// Boxes of vehicles that drive by now say nothing about later.
		const { crowded } = space;
		space.crowded = 0;
		const town = { ...this.ground, busy: undefined };
		const doors = any ? room.doors : room.doors.slice(0, 1);
		const found = doors.some((door) => landing(at, door, room, 0, town, foot));
		space.crowded = crowded;
		return found;
	}
}
