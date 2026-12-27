// One car (van, bicycle ...) that takes somebody along. It is the drawn body of vehicle `lead` of
// the traffic, gone its own way: where it is follows from its acts (script.ts). The places it
// borrows in the traffic drive on without a body until nobody can see them.
import { newPose, type Pose, type Trip } from '../move/ride';
import { paintFor } from '../traffic/drive';
import { LAMP } from '../traffic/look/material';
import type { Kind } from '../traffic/sim/kinds';
import type { World } from '../traffic/sim/world';
import type { Body } from './crowd';
import type { Taker } from './kinds/taker';
import type { Halt } from './kerb';
import type { Offer, Room, Word } from './offer';
import type { Start } from './pull';
import { type Act, actAt, metres, placeIn, speedIn, type Stand } from './script';

/** Seconds a window needs to go down, once it stands. */
const WINDOW = 1.1;
/** Seconds one signals before the kerb and away from it. */
const SIGNS = 3;
/** Metres before and behind the front wheel whose bends make a rider lean. */
const AHEAD = [-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6];
const near = newPose();

/** Whether vehicle `i` of the traffic is a taxi: the traffic paints them ivory. */
export const isTaxi = (i: number, make: Kind): boolean => paintFor(make, i).taxi;

export type Phase =
	/** On its way to the kerb, waiting there, setting off or driving, and gone for good. */
	'comes' | 'stands' | 'drives' | 'gone';

export class Lift implements Offer {
	readonly kind: string;
	readonly sign?: string;
	readonly cabins: readonly Room[];
	readonly body: Body;
	readonly acts: Act[] = [];
	phase: Phase = 'comes';
	halt!: Halt;
	/** How it goes on from where it stands, as far as that is known. */
	next: Start | null = null;
	/** Whoever climbs in or out, or sits inside. */
	guest: 'none' | 'climbs' | 'in' = 'none';
	/** It has let its guest out and only wants to be gone. */
	done = false;
	/** Its guest has said stop, since that second. */
	asked = -1;
	/** At a red light: until when it surely stands there, for a guest who wants out badly. */
	pause = -1;
	/** Not before this second it may set off. */
	ready = 0;
	/** The place in the traffic it has now, and all it has borrowed. */
	slot: number;
	readonly borrowed = new Set<number>();

	constructor(
		readonly id: string,
		readonly taker: Taker,
		readonly make: Kind,
		readonly lead: number,
		readonly world: World
	) {
		this.kind = taker.kind;
		if (lead >= 0 && isTaxi(lead, make)) this.sign = 'taxi';
		this.cabins = [taker.room(make)];
		this.body = taker.body(make);
		this.slot = lead;
		// Whoever came from nowhere has no place in the traffic.
		if (lead >= 0) this.borrowed.add(lead);
	}

	private act(time: number): Act | null {
		return actAt(this.acts, time);
	}

	pose(time: number, _body: number, out: Pose): boolean {
		const act = this.act(time);
		if (!act || (act.does === 'slot' && this.world.now.path[act.who] === -1)) return false;
		placeIn(act, this.world, this.body, time, out);
		if (!this.taker.leans) return true;
		const v = speedIn(act, this.world, time);
		// Nobody throws a bicycle from one side to the other: it begins to lean before the bend.
		let turn = 0;
		for (const by of AHEAD) turn += placeIn(act, this.world, this.body, time, near, by).steer;
		const lean = ((v * v * turn) / AHEAD.length / this.body.base) * (1 / 9.8);
		out.lean = Math.atan(lean);
		return true;
	}

	/** Metres rolled, for the wheels and the pedals. */
	rolled(time: number): number {
		const act = this.act(time);
		return act ? metres(act, this.world, time) : 0;
	}

	speed(time: number): number {
		const act = this.act(time);
		return act ? speedIn(act, this.world, time) : 0;
	}

	/** The kerb it stands at or drives to; red lights on the way are none. */
	get stand(): Stand | null {
		const last = this.acts.at(-1);
		return last?.does === 'stand' ? last : null;
	}

	/** Seconds it has to be able to stand for somebody to get out. */
	get lets(): number {
		return (this.cabins[0]!.doors[0]!.takes ?? 2) + 4;
	}

	/** Brake lamps and indicators: to the right for the kerb, to the left away from it. */
	lamps(time: number): number {
		const { stand, next } = this;
		const v = this.speed(time);
		let on = v < 0.15 || (v - this.speed(time - 0.15)) / 0.15 < -0.9 ? LAMP.brake : 0;
		const from = stand?.from ?? Infinity;
		// Whoever stops in the lane blinks on both sides.
		if (stand && !stand.shift && time > from - SIGNS && this.guest !== 'none')
			return on | LAMP.right | LAMP.left;
		if (time > from - SIGNS && !(next && next.from < time + SIGNS)) return on | LAMP.right;
		if (stand && next) on |= LAMP.left;
		const last = this.acts.findLast((a) => a.does === 'stand' && a.to < time);
		return last && time < last.to + SIGNS ? on | LAMP.left : on;
	}

	/** How far the window beside the guest is down, 0 to 1. */
	window(time: number): number {
		const { stand } = this;
		if (!stand || this.guest === 'in' || time < stand.from) return 0;
		return Math.min((time - stand.from) / WINDOW, 1);
	}

	trip(time: number, out: Trip): void {
		const { world, acts } = this;
		out.line = '';
		out.to = '';
		out.speed = this.speed(time);
		out.doors = this.open(time) ? 1 : 0;
		out.side = -1;
		// The street it drives in now.
		const act = this.act(time) ?? acts.at(-1);
		const path = act ? pathAt(act, world, time) : -1;
		out.stop = path >= 0 && path < world.plan.lanes ? (world.plan.net.lanes[path]!.name ?? '') : '';
	}

	open(time: number): boolean {
		const { stand, taker, phase, guest } = this;
		const takes = this.cabins[0]!.doors[0]!.takes ?? 2;
		if (phase === 'drives' && guest !== 'none') return time < this.pause - takes - 0.4;
		if (phase !== 'stands' || !stand || time < stand.from + taker.opens) return false;
		if (this.done) return false;
		// Nobody is asked in who would not be seated when it has to go.
		const need = guest === 'none' ? takes + taker.settles : 0;
		return !this.next || this.next.from > time + need;
	}

	tell(word: Word, time: number): void {
		if (word === 'climbs') this.guest = 'climbs';
		if (word === 'in') {
			this.guest = 'in';
			this.asked = -1;
			this.ready = time + this.taker.settles;
		}
		if (word === 'stop' && this.asked < 0) this.asked = time;
		if (word === 'out') {
			this.guest = 'none';
			this.done = true;
			this.ready = time + 1.2;
		}
	}
}

function pathAt(act: Act, world: World, time: number): number {
	if (act.does === 'slot') return world.now.path[act.who]!;
	const u = metres(act, world, time);
	const { paths, from } = act.route;
	let k = paths.length - 1;
	while (k > 0 && u < from[k]!) k--;
	return paths[k]!;
}
