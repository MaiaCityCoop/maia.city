// Whether a drive touches anybody, asked of what everybody is known to do (ahead.ts). It keeps more
// than a hand's breadth: whoever crosses our way may not be there three steps earlier or later.
import type { Plan } from '../traffic/network/plan';
import { SIZE, TRAM } from '../traffic/sim/kinds';
import { VEHICLES } from '../traffic/sim/state';
import { newPose } from '../move/ride';
import { type Ahead, BODIES, STEP } from './ahead';
import type { Kerb } from './kerb';
import { driven } from './pace';
import { bodyAt, type Route, type Shift, type Wheelbase } from './route';
import type { Drive, Stand } from './script';
import { hitting, slab } from './slab';

/** The body that drives: its wheels, its width, whose lanes it uses and the most it can do. */
export type Body = Wheelbase & { width: number; use: number; top: number };

/** Metres kept to others in front and behind while moving and at the kerb; and to the side. */
const LONG = 0.8;
const REST = 0.5;
const SIDE = 0.15;
/** Steps before and after ours in which nobody else may be where we are. */
const APART = 3;
/** Metres around us within which somebody could come close in a second. */
const AROUND = 32;
/** Squared metres between two middles from which a bus and a van cannot touch. */
const TOUCH = 12 ** 2;

const pose = newPose();
const theirs = slab();

export class Crowd {
	/** Our own box where it was looked at last. */
	readonly mine = slab();
	private readonly close: number[] = [];
	private readonly seen = new Int32Array(BODIES);
	private turn = 0;

	constructor(
		readonly ahead: Ahead,
		readonly kerb: Kerb
	) {}

	private get plan(): Plan {
		return this.ahead.world.plan;
	}

	/** Puts our box where a body with its front at `u` stands. */
	put(route: Route, u: number, body: Body, shift: Shift | null): void {
		const { mine } = this;
		bodyAt(this.plan, route, u, body, shift, pose);
		const k = 1 / Math.max(Math.hypot(pose.fx, pose.fz), 1e-6);
		mine.x = pose.x;
		mine.z = pose.z;
		mine.fx = pose.fx * k;
		mine.fz = pose.fz * k;
		mine.half = body.length / 2;
		mine.wide = body.width / 2;
	}

	private begin(): void {
		this.close.length = 0;
		this.turn++;
	}

	/** Remembers everybody near our box at a step. */
	private gather(step: number): void {
		const { ahead, mine, seen, turn, close } = this;
		const { bodies } = ahead;
		let k = ahead.where(Math.min(Math.max(step, ahead.first), ahead.last), 0);
		for (let b = 0; b < BODIES; b++, k += 4) {
			// Whoever is out of the world is not a number, and that is never near.
			if (!(Math.abs(bodies[k]! - mine.x) + Math.abs(bodies[k + 1]! - mine.z) < AROUND)) continue;
			if (seen[b] === turn) continue;
			seen[b] = turn;
			close.push(b);
		}
	}

	private hits(step: number, a: number, b: number, long: number): boolean {
		const { ahead } = this;
		if (step < ahead.first || step > ahead.last) return false;
		const { bodies, world } = ahead;
		for (const i of this.close) {
			if (i === a || i === b) continue;
			const k = ahead.where(step, i);
			// Out of the world is not a number, and never near.
			const [dx, dz] = [bodies[k]! - this.mine.x, bodies[k + 1]! - this.mine.z];
			if (!(dx * dx + dz * dz < TOUCH)) continue;
			const size = i < VEHICLES ? SIZE[world.kinds[i]!] : null;
			theirs.x = bodies[k]!;
			theirs.z = bodies[k + 1]!;
			theirs.fx = bodies[k + 2]!;
			theirs.fz = bodies[k + 3]!;
			theirs.half = (size ? size.length : TRAM.section) / 2;
			theirs.wide = (size ? size.width : TRAM.width) / 2;
			if (hitting(this.mine, theirs, long, SIDE)) return true;
		}
		return false;
	}

	/** Whether nobody and nothing is touched in any of these acts. `a` and `b` are ours. */
	free(acts: readonly (Drive | Stand)[], body: Body, a: number, b: number): boolean {
		return acts.every((act) => {
			if (act.does === 'drive') return this.passes(act, body, a, b);
			const [first, last] = [Math.ceil(act.from / STEP), Math.floor(act.to / STEP)];
			if (last > this.ahead.last) return false;
			return this.stands(act.route, act.u, body, act.shift, first, a, b, last) >= last;
		});
	}

	private passes(act: Drive, body: Body, a: number, b: number): boolean {
		const [first, last] = [Math.ceil(act.from / STEP), Math.floor(act.to / STEP)];
		if (last > this.ahead.last) return false;
		this.begin();
		for (let n = first; n <= last + 4; n += 5) {
			this.put(act.route, driven(act.table, n * STEP - act.from), body, act.shift);
			this.gather(n);
		}
		for (let n = first; n <= last; n++) {
			this.put(act.route, driven(act.table, n * STEP - act.from), body, act.shift);
			if (this.hits(n, a, b, LONG)) return false;
			if (this.hits(n - APART, a, b, 0) || this.hits(n + APART, a, b, 0)) return false;
			if (this.kerb.touches(this.mine)) return false;
		}
		return true;
	}

	/** The last step until which a standing body is in nobody's way. */
	stands(
		route: Route,
		u: number,
		body: Body,
		shift: Shift | null,
		from: number,
		a: number,
		b: number,
		to = this.ahead.last
	): number {
		this.put(route, u, body, shift);
		this.begin();
		for (let n = from; n <= to; n += 8) this.gather(n);
		for (let n = from; n <= to; n++) if (this.hits(n, a, b, REST)) return n - 3;
		return to;
	}
}
