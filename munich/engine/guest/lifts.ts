// Who stops for a hand held out at the kerb, and what becomes of them. The traffic itself is not
// told anything: every vehicle keeps its place in it, second by second, whether somebody rides
// along or not (pull.ts says how a car leaves its place and takes another one).
//
// Everything is decided on the even steps of the traffic, so the frame rate changes nothing.
import type { Walls } from '../../city/outlines';
import { newPose } from '../move/ride';
import type { Space } from '../move/space';
import type { Cam } from '../move/wish';
import { boxIn } from '../move/yard';
import type { Place } from '../traffic/parked';
import { carPose } from '../traffic/sim/pose';
import type { World } from '../traffic/sim/world';
import { Ahead, STEP } from './ahead';
import { taxiFor } from './call';
import type { Cast, Stray } from './cast';
import { Eyes } from './eyes';
import { type Halt, Kerb } from './kerb';
import { within } from './inside';
import type { Foot, Outside } from './landing';
import { Lift } from './lift';
import type { Offer, Offers } from './offer';
import { Places } from './places';
import { better, Pull, RATHER, type Start, type Stop } from './pull';
import { follow, hidden, routeOf } from './route';
import { actAt, type Slot, type Stand } from './script';
import { Seeker, type Try } from './seek';
import { sooner, tour } from './tour';
import type { Hail } from './travel';

/** How many stops are thought through in one step of the traffic. */
const THINKS = 1;
/** Nobody waits longer than this for somebody who does not get in. */
const PATIENCE = 25;
/** Seconds after which a guest who has said stop may get out at a red light, too. */
const LONG = 6;
/** And those after which it stops in its lane for them, with all its indicators on. */
const LATE = 10;
/** Seconds between coming down at a kerb and holding out a hand, and those one looks ahead. */
const LANDS = 12;
const KNOWN = 100;
/** Seconds before its place at the kerb is needed by others. */
const HASTE = 6;
/** Seconds before the end of the drawn world at which a driver says that it ends here. */
const ENDS = 75;

const pose = newPose();
const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

export class Lifts implements Offers, Hail, Cast {
	readonly all: Lift[] = [];
	readonly eyes: Eyes;
	readonly ahead: Ahead;
	readonly kerb: Kerb;
	readonly pull: Pull;
	readonly places: Places;
	private readonly seeker: Seeker;
	/** Only these kinds are looked for; null is whoever comes. For films and trials. */
	wants: string | null = null;
	/** Whoever stands here has asked for a car or a taxi: for a while nobody else stops. */
	cars = false;
	/** Everybody asked stops. For films and trials. */
	kind = false;
	private time = 0;
	private readonly stray: Stray = { pose: newPose(), v: 0, a: 0, run: 0, on: 0 };
	private hand: Foot | null = null;
	private readonly at: Foot = { x: 0, y: 0, z: 0 };
	private thought = -1;
	private count = 0;

	constructor(
		readonly world: World,
		parked: readonly Place[],
		readonly ground: Outside,
		walls?: Walls,
		/** Somebody else at another kerb of the same city: what they know need not be learnt twice. */
		known?: Partial<Pick<Lifts, 'ahead' | 'kerb' | 'pull'>>
	) {
		this.eyes = new Eyes(walls);
		this.ahead = known?.ahead ?? new Ahead(world);
		this.kerb = known?.kerb ?? new Kerb(world.plan, parked);
		this.pull = known?.pull ?? new Pull(this.ahead, this.kerb);
		this.places = new Places(this.kerb, ground);
		this.seeker = new Seeker(this);
	}

	to(time: number, hour: number): void {
		this.time = time;
		this.world.to(time, hour);
		if (!this.ahead.follows(time, !!this.hand || this.all.length > 0)) return;
		const step = this.world.now.clock[0]!;
		if (step === this.thought) return;
		this.thought = step;
		for (const lift of this.all) this.run(lift, step);
		for (let i = this.all.length - 1; i >= 0; i--)
			if (this.all[i]!.phase === 'gone') this.all.splice(i, 1);
		if (!this.hand || this.coming()) return;
		const found = this.seeker.find(step, this.hand);
		if (found) this.take(...found, step);
	}

	near(time: number, x: number, _y: number, z: number, r: number, out: Offer[]): number {
		let n = 0;
		for (const lift of this.all)
			if (lift.pose(time, 0, pose) && Math.hypot(pose.x - x, pose.z - z) < r + 3) out[n++] = lift;
		return n;
	}

	beside(at: Foot): boolean {
		return this.places.beside(at);
	}

	/** Whether a taxi could come to a hand held out there soon, as the traffic will be. */
	comes(at: Foot, time: number): boolean {
		this.ahead.rush(time, KNOWN);
		const sees = (x: number, z: number) => this.eyes.from(at.x, at.y + 1.7, at.z, x, z);
		return taxiFor(this, at, this.world.now.clock[0]! + LANDS / STEP, sees) !== null;
	}

	wave(at: Foot, eye: Cam, time: number): void {
		this.eyes.look(eye);
		if (!this.hand) this.seeker.begin(time);
		this.hand = Object.assign(this.at, { x: at.x, y: at.y, z: at.z });
	}

	rest(): void {
		this.hand = null;
	}

	seen(eye: Cam): void {
		this.eyes.look(eye);
	}

	/** Whether vehicle `i` of the traffic is not where the traffic has it. */
	away(i: number): boolean {
		return this.all.some((l) => l.borrowed.has(i));
	}

	/** Its body while it gives somebody a lift; null for a place that is only borrowed. */
	drawn(i: number): Stray | null {
		const { time, stray, eyes } = this;
		const lift = this.all.find((l) => l.lead === i && !l.taker.stranger);
		if (!lift || within(lift, time, eyes.cam) || !lift.pose(time, 0, stray.pose)) return null;
		stray.v = lift.speed(time);
		stray.a = (stray.v - lift.speed(time - 0.15)) / 0.15;
		stray.run = lift.rolled(time);
		stray.on = lift.lamps(time);
		return stray;
	}

	/** Puts the lifts near a place among the things one cannot walk through. */
	crowd(space: Space, x: number, z: number, r: number): void {
		for (const lift of this.all)
			if (lift.pose(this.time, 0, pose) && Math.hypot(pose.x - x, pose.z - z) < r)
				boxIn(space, pose, lift.cabins[0]!);
	}

	/** Somebody has stopped or is about to. */
	private coming(): boolean {
		return this.all.some((l) => l.phase !== 'drives' && !l.done);
	}

	/** Whether a vehicle of the traffic can vanish or appear now. */
	readonly unseen = (i: number): boolean => {
		if (this.world.now.path[i] === -1) return true;
		carPose(this.world, i, this.world.kinds[i]!, pose);
		return !this.eyes.sees(pose.x, pose.z);
	};

	readonly sees = (x: number, z: number): boolean => this.eyes.sees(x, z);

	/** From now on its body goes its own way: first where it would have gone anyway. */
	private take({ who, taker, make, halt, called }: Try, stop: Stop, step: number): void {
		const lead = who < 0 ? -1 - this.count : who;
		const lift = new Lift(`${taker.kind}-${lead}-${this.count++}`, taker, make, lead, this.world);
		const from = step * STEP - 1;
		lift.halt = halt;
		// How it can go on was known before it stopped; something better may come up.
		lift.next = stop.next ?? null;
		this.all.push(lift);
		if (who < 0 || called) {
			lift.acts.push(...stop.way, stop.stand);
			return;
		}
		const route = routeOf(this.ahead, who, step);
		lift.acts.push(
			{ does: 'slot', who, route, from, to: stop.way[0]!.from },
			...stop.way,
			stop.stand
		);
	}

	/** One step in the life of a lift. */
	private run(lift: Lift, step: number): void {
		const time = step * STEP;
		for (const b of lift.borrowed)
			if (b !== lift.slot && b !== lift.lead && this.unseen(b)) lift.borrowed.delete(b);
		if (lift.phase === 'comes') {
			const last = lift.stand!;
			const [first, brakes] = lift.acts;
			// Nobody stops for a hand that is down again before one has to brake.
			const free = first!.does === 'slot' && time < brakes!.from - STEP;
			if (!this.hand && lift.guest === 'none' && free) this.passes(lift);
			else if (time >= last.from) lift.phase = 'stands';
			// On its way to a kerb far off when its guest says stop.
			else if (lift.asked >= 0 && !lift.done) this.turnsIn(lift, step);
		} else if (lift.phase === 'stands') this.waits(lift, step);
		else this.rides(lift, step);
	}

	private passes(lift: Lift): void {
		lift.acts.length = 1;
		(lift.acts[0] as Slot).to = Infinity;
		lift.phase = 'drives';
		lift.done = true;
	}

	/** At the kerb: somebody gets in or out, and then there has to be a place to go on in. */
	private waits(lift: Lift, step: number): void {
		const time = step * STEP;
		const stand = lift.stand!;
		const { crowd } = this.pull;
		const [a, b] = [lift.lead, lift.slot];
		const rests = time - stand.from > PATIENCE;
		// Nobody has got in: then it only wants to be gone.
		if (rests && lift.guest === 'none') lift.done = true;
		const goes = lift.done || rests || (lift.guest === 'in' && lift.asked < 0);
		const need = (lift.cabins[0]!.doors[0]!.takes ?? 2) + lift.taker.settles + 1;
		const after = goes ? Math.max(time + 0.3, lift.ready) : time + need;
		const { next } = lift;
		const late =
			!next || next.from < (goes ? time : after) || (next.who >= 0 && !this.unseen(next.who));
		// Every second, and whenever what was planned does not fit any more.
		if (late || (goes && step % 5 === 0)) {
			const until = crowd.stands(stand.route, stand.u, lift.body, stand.shift, step, a, b);
			stand.to = Math.max(until * STEP, time + 0.2);
			const found = this.onward(lift, stand, after);
			if (found && (goes ? better(found, lift.next, after) : true)) lift.next = found;
			// Better too early for a guest than through somebody else.
			else if (lift.next && lift.next.from < time) lift.next = null;
			// Boxed in, and empty: it is gone once nobody looks, or before others need its place.
			const stays = lift.next || !lift.done || !lift.pose(time, 0, pose);
			if (!stays && (!this.sees(pose.x, pose.z) || stand.to <= time + 0.2)) {
				lift.acts.length = 0;
				lift.phase = 'drives';
				return;
			}
			stand.to = Infinity;
		}
		if (!lift.next || time + STEP < lift.next.from || lift.guest === 'climbs') return;
		// Alone out of sight is no way to go with somebody on the back seat.
		if (lift.next.who < 0 && !lift.next.end && !lift.done) lift.next = null;
		else this.goes(lift);
	}

	/** How it could go on: in the place of another one, or alone, to be gone or to another kerb. */
	private onward(lift: Lift, stand: Stand, after: number): Start | null {
		const { halt, body, lead, taker, make } = lift;
		const { pull } = this;
		// Alone round the corner, or with the others where somebody watches it go.
		// Before others drive through it, one of them missing from the queue is the smaller fault.
		const may = stand.to - after < HASTE ? undefined : this.unseen;
		if (lift.done)
			return (
				pull.vanishes(stand, halt, body, after, lead, this.sees) ??
				pull.leaves(stand, halt, body, after, lead, may)
			);
		const next = pull.leaves(stand, halt, body, after, lead, may);
		if (next && next.from < after + RATHER) return next;
		const lands = (h: Halt) => this.places.steps(h, taker, make);
		return tour(pull, stand, halt, body, after, lead, lands) ?? next;
	}

	private goes(lift: Lift): void {
		const { way, from, who, step, end } = lift.next!;
		lift.stand!.to = from;
		lift.next = null;
		lift.phase = 'drives';
		lift.asked = -1;
		if (end) {
			lift.acts.push(...way, end.stand);
			lift.halt = end.halt;
			lift.phase = 'comes';
			return;
		}
		if (who < 0) {
			lift.acts.push(...way);
			return;
		}
		const route = routeOf(this.ahead, who, step);
		lift.acts.push(...way, { does: 'slot', who, route, from: way.at(-1)!.to, to: Infinity });
		lift.borrowed.add(who);
		lift.slot = who;
	}

	/** In the place of another car, until its guest wants to get out or the drawn world ends. */
	private rides(lift: Lift, step: number): void {
		const time = step * STEP;
		const slot = lift.acts.at(-1);
		if (!slot) {
			// Its body is free again as soon as nobody sees the place it left empty.
			if (lift.lead < 0 || this.unseen(lift.lead)) lift.phase = 'gone';
			return;
		}
		if (slot.does === 'slot') follow(this.ahead, slot.route, slot.who);
		if (lift.done) {
			const path = slot.does === 'slot' ? this.world.now.path[slot.who]! : 0;
			const there = lift.pose(time, 0, pose) && !hidden(this.world.plan, path);
			if (there && this.eyes.sees(pose.x, pose.z)) return;
			if (!there || time >= slot.from) lift.acts.length = 0;
			return;
		}
		if (slot.does !== 'slot' || time < slot.from) {
			if (lift.asked >= 0) this.turnsIn(lift, step);
			return;
		}
		if (lift.asked < 0 && this.ends(slot.who, step)) lift.asked = time;
		// Never through the rim of the drawn world with somebody inside.
		if (hidden(this.world.plan, this.world.now.path[slot.who]!)) lift.phase = 'gone';
		if (lift.phase === 'gone') lift.acts.length = 0;
		else if (lift.asked >= 0 && !this.atRed(lift, step, slot)) this.pullsIn(lift, slot, step);
	}

	/** Who has asked for long gets out where the car, alone too, waits for green by a pavement. */
	private atRed(lift: Lift, step: number, slot?: Slot): boolean {
		const { ahead } = this;
		const time = step * STEP;
		if (time < lift.pause) return true;
		if (time - lift.asked < LONG) return false;
		const last = Math.min(step + 300, ahead.last);
		let n = step;
		const act = slot ? null : actAt(lift.acts, time);
		if (act?.does === 'stand' && act !== lift.stand) n = act.to / STEP;
		while (slot && n < last && ahead.v(n, slot.who) < 0.02) n++;
		if ((n - step) * STEP < (lift.cabins[0]!.doors[0]!.takes ?? 2) + 2) return false;
		if (!lift.pose(time, 0, pose) || !this.places.door(pose, lift.taker, lift.make, true))
			return false;
		lift.pause = n * STEP;
		return true;
	}

	/** What somebody will see who has got out at a place: all round, as far as the houses. */
	private from({ path, s }: Halt): (x: number, z: number) => boolean {
		this.world.plan.paths.at(path, s, spot);
		const { x, y, z } = spot;
		return (u, v) => this.eyes.from(x, y + 1.7, z, u, v);
	}

	/** Whether a vehicle leaves the drawn world soon. */
	private ends(who: number, step: number): boolean {
		return this.ahead.rim(who, step) < step + ENDS / STEP;
	}

	/** Looks for the next kerb on its way at which it may stop. */
	private pullsIn(lift: Lift, slot: Slot, step: number): void {
		const { ahead, world } = this;
		const time = step * STEP;
		const late = time - lift.asked > LATE;
		const [every, thinks] = late ? [20, THINKS * 3] : [50, THINKS * 2];
		// A different stretch in every step; what is too near to brake for costs nothing.
		let tried = 0;
		const rim = ahead.rim(slot.who, step);
		const first = step + 10 + ((step * 37) % every);
		for (let n = first; n <= ahead.last - 60 && tried < thinks; n += every) {
			const path = ahead.path(n, slot.who);
			if (n >= rim) return;
			if (path >= world.plan.lanes || !ahead.v(n, slot.who)) continue;
			const s = ahead.s(n, slot.who);
			const halt = this.places.lets(lift, path, s, late);
			if (!halt) continue;
			tried++;
			const stop = this.pull.stop(
				...([slot.who, halt, lift.body, step + 1, lift.lets, lift.lead] as const),
				this.from(halt)
			);
			if (!stop) continue;
			slot.to = stop.way[0]!.from;
			this.stops(lift, stop);
			return;
		}
	}

	/** The same while it still drives alone. */
	private turnsIn(lift: Lift, step: number): void {
		if (this.atRed(lift, step)) return;
		const late = step * STEP - lift.asked > LATE;
		const lands = (path: number, s: number) => this.places.lets(lift, path, s, late);
		const stop = sooner(this.pull, lift, step, lands, (h) => this.from(h));
		if (stop) this.stops(lift, stop);
	}

	private stops(lift: Lift, { way, stand, halt, next }: Stop): void {
		lift.acts.push(...way, stand);
		lift.halt = halt;
		lift.next = next ?? null;
		lift.phase = 'comes';
	}
}
