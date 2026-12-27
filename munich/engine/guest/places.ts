// Where somebody could stop for a hand held out: a free kerb close by, with a pavement beside the
// door.
import { newPose } from '../move/ride';
import type { Kind } from '../traffic/sim/kinds';
import type { Halt, Kerb } from './kerb';
import { TAKERS } from './kinds/road';
import type { Taker } from './kinds/taker';
import { type Foot, landing, type Outside } from './landing';
import type { Lift } from './lift';
import { bodyAt } from './route';

/** Metres before and behind the walker at which a car may come to stand, best first. */
const BESIDE = [0, 1.6, -1.6, 3.4, 5.4, -3.2, 7.6, 10];

const pose = newPose();
const foot: Foot = { x: 0, y: 0, z: 0 };

export class Places {
	private readonly stood = { x: 1e9, z: 1e9, may: false };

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
			if (off === null || !this.steps({ path: by.path, s, off }, taker, make)) continue;
			if (out.push({ path: by.path, s, off }) === 2) break;
		}
		return out;
	}

	/** A place to let somebody out with the front at `s`; in the lane for whoever has asked long. */
	lets({ body, taker, make }: Lift, path: number, s: number, late: boolean): Halt | null {
		const at = [path, s, body, body.width, body.use] as const;
		const off = this.kerb.allows(...at) ?? (late ? this.kerb.pauses(...at) : null);
		if (off === null || !this.steps({ path, s, off }, taker, make, late)) return null;
		return { path, s, off };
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
