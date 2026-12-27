// The boats of the lake as something to ride in. Some have somebody at the oars or the pedals, who
// takes a guest once round the islands and lands wherever they ask; the others wait at the jetty
// for whoever wants to row themselves. The lake moves in even steps, so it is the same lake
// whatever the frame rate.
import { ease, swing } from '../../../move/wish';
import type { Pose, Trip } from '../../../move/ride';
import type { Offer, Offers, Room, Word } from '../../offer';
import { type Afloat, afloat, float, type Hull, poseOn, speedOf } from './hull';
import { Pilot } from './pilot';
import type { Landing } from './shore';
import { Track } from './track';

/** Seconds of one step of the lake. */
const TICK = 0.05;
/** Slower than this somebody can get in and out, m/s. */
const STILL = 0.3;
/** How far a boat may lie from its landing to be reached from there. */
const LIES = 0.5;

type Hands = { from: Afloat; to: { x: number; z: number; yaw: number }; t: number; lasts: number };
const KEYS = ['x', 'z', 'yaw', 'stroke', 'ahead', 'side', 'pitch', 'roll'] as const;

/** One boat, with or without somebody who works it. */
export class Boat implements Offer {
	readonly kind: string;
	readonly cabins: readonly Room[];
	/** Now and one step before; what is seen lies between the two. */
	readonly now: Afloat;
	private readonly was: Afloat;
	private readonly shown: Afloat;
	/** The number of its berth. */
	no = 0;
	/** Whether a guest sits in it. */
	guest = false;
	/** Worked by its guest in this step. */
	private worked = -1;
	/** Where the crew is going, and the hands that bring the boat in or push it off. */
	goal: Landing | null = null;
	private hands: Hands | null = null;
	private tour: Landing[] = [];
	/** Seconds until the crew pushes off, or -1. */
	private ready = -1;
	private track?: Track<(typeof KEYS)[number]>;

	constructor(
		readonly id: string,
		readonly hull: Hull,
		readonly crew: boolean,
		readonly home: Landing,
		private readonly lake: Lake
	) {
		this.kind = hull.kind;
		this.cabins = [crew ? hull.crewed : hull.alone];
		this.now = afloat(home.x, home.z, home.yaw);
		this.was = { ...this.now };
		this.shown = { ...this.now };
		this.at = home;
	}
	/** The landing it lies at, or null out on the water. */
	at: Landing | null;

	/** Where it is drawn. */
	seen(time: number): Afloat {
		const { now, was, shown, track, lake } = this;
		if (track?.knows(time) && time < lake.time - TICK * 4) {
			track.at(time, shown);
			return shown;
		}
		const k = Math.min(Math.max((time - lake.time) / TICK + 1, 0), 1);
		for (const key of KEYS) shown[key] = was[key] + (now[key] - was[key]) * k;
		return shown;
	}

	pose(time: number, _body: number, out: Pose): boolean {
		poseOn(this.seen(time), time, out);
		return true;
	}

	trip(_time: number, out: Trip): void {
		out.line = '';
		out.to = this.goal?.name ?? '';
		out.stop = this.at?.name ?? '';
		out.speed = speedOf(this.now);
		out.doors = this.still ? 1 : 0;
		out.side = 0;
	}

	/** Whether hands push it off or bring it in, and nobody rows. */
	get handled(): boolean {
		return this.hands !== null;
	}

	private get still(): boolean {
		return !this.hands && speedOf(this.now) < STILL && Math.abs(this.now.w) < 0.2;
	}

	/** One gets in and out wherever it lies still; whether there is ground the foot finds out. */
	open(): boolean {
		return this.still && (!this.crew || this.at !== null) && this.ready < 0;
	}

	tell(word: Word): void {
		if (word === 'in') {
			this.guest = true;
			if (this.crew) this.ready = 1.6;
			this.tour = this.crew ? this.lake.tour(this) : [];
		}
		if (word === 'out') this.guest = false;
		if (word === 'out' && this.crew) this.ready = this.at === this.home ? -1 : 4;
		if (word !== 'stop' || !this.crew) return;
		this.tour = [];
		// The nearest landing by water that nobody lies at; not the one just left.
		this.goal = this.lake.nearest(this);
	}

	/** The guest's own arms: how hard, and to which side. */
	work(_seat: number, ahead: number, side: number, _dt: number, time: number): void {
		if (this.crew) return;
		this.now.ahead = ahead;
		this.now.side = side;
		this.worked = time;
		if (ahead || side) this.at = null;
	}

	step(time: number): void {
		const { now, was, hull, lake } = this;
		Object.assign(was, now);
		if (this.crew) this.rowed(time);
		else if (time - this.worked > 0.3) now.ahead = now.side = 0;
		if (this.hands) this.byHand(this.hands);
		else if (!this.at) float(now, hull, TICK, lake.all);
		if (!this.track && (this.guest || !this.at)) this.track = new Track(KEYS);
		this.track?.note(time, now);
	}

	/** What the crew does: waits, pushes off, rows, brings the boat in. */
	private rowed(_time: number): void {
		const { now, lake } = this;
		if (this.hands) return;
		if (this.ready >= 0) {
			this.ready -= TICK;
			if (this.ready >= 0) return;
			const { at } = this;
			if (!at) return;
			this.goal ??= this.tour.shift() ?? this.home;
			const { fromX: x, fromZ: z, yaw } = at;
			this.at = null;
			this.reach({ x, z, yaw });
			return;
		}
		if (!this.goal || this.at) return;
		if (!lake.pilot.steer(now, this.hull, this.goal, lake.away)) return;
		// Once round the lake one only passes by; the last landing is where one gets out.
		const next = this.guest ? this.tour.shift() : undefined;
		if (next) this.goal = next;
		else this.reach(this.goal);
	}

	private reach({ x, z, yaw }: { x: number; z: number; yaw: number }): void {
		const { now } = this;
		now.ahead = now.side = 0;
		const turn = Math.abs(swing(now.yaw, yaw));
		const lasts = 2.5 + turn * 2.4 + Math.hypot(x - now.x, z - now.z) * 1.5;
		this.hands = { from: { ...now }, to: { x, z, yaw }, t: 0, lasts };
	}

	/** Turned on the spot first, then moved sideways or back by hand, oar and rope. */
	private byHand(hands: Hands): void {
		const { now } = this;
		const { from, to, lasts } = hands;
		hands.t += TICK;
		const k = Math.min(hands.t / lasts, 1);
		const turn = swing(from.yaw, to.yaw);
		const early = Math.min(Math.abs(turn) / 2, 0.45);
		const [r, s] = [ease(k / (1 - 0.25)), ease((k - early) / (1 - early))];
		// What way it still has on runs out in the first seconds.
		const rest = 0.8 * (1 - Math.exp(-hands.t / 0.8)) * (1 - s);
		const [x, z] = [now.x, now.z];
		now.x = from.x + (to.x - from.x) * s + from.vx * rest;
		now.z = from.z + (to.z - from.z) * s + from.vz * rest;
		now.yaw = from.yaw + turn * r;
		now.vx = (now.x - x) / TICK;
		now.vz = (now.z - z) / TICK;
		now.w = 0;
		now.pitch *= 0.97;
		now.roll *= 0.97;
		if (k < 1) return;
		now.vx = now.vz = 0;
		this.hands = null;
		if (!this.goal || Math.hypot(to.x - this.goal.x, to.z - this.goal.z) > LIES) return;
		this.at = this.goal;
		this.goal = null;
		if (!this.guest && this.at !== this.home) this.ready = 4;
	}
}

/** Where a boat of the hire lies, and what it is. */
export type Berth = {
	x: number;
	z: number;
	yaw: number;
	hull: Hull;
	stern: boolean;
	crew: boolean;
	no?: number;
};

export class Lake implements Offers {
	readonly boats: Boat[] = [];
	readonly landings: readonly Landing[];
	readonly pilot = new Pilot();
	/** Every boat on the water, and those that are not at their place. */
	readonly all: Afloat[] = [];
	readonly away: Afloat[] = [];
	/** Adds boats that are not ours, as they are at a second: whoever else is out on the lake. */
	others?: (time: number, out: Afloat[]) => void;
	/** The second up to which it has moved. */
	time = 0;

	constructor(
		berths: readonly Berth[],
		banks: readonly Landing[],
		home: (berth: Berth) => Landing
	) {
		// A stretch of water behind a bridge too narrow for oars is another lake.
		const first = berths[0] && home(berths[0]);
		this.landings = first ? banks.filter((to) => this.pilot.joins(first, to)) : [];
		berths.forEach((b, i) => {
			const boat = new Boat(`${b.hull.kind}-${b.no ?? i}`, b.hull, b.crew, home(b), this);
			boat.no = b.no ?? i;
			this.boats.push(boat);
			this.all.push(boat.now);
		});
	}

	to(time: number): void {
		// A jump in time, as in a film: nobody has rowed meanwhile.
		if (Math.abs(time - this.time) > 3) {
			if (time > this.time) this.time = Math.floor(time / TICK) * TICK;
			return;
		}
		while (this.time < time - 1e-9) {
			this.time = (Math.round(this.time / TICK) + 1) * TICK;
			this.away.length = 0;
			this.all.length = this.boats.length;
			for (const boat of this.boats) if (!boat.at) this.away.push(boat.now);
			if (this.others && this.away.length) {
				this.others(this.time, this.all);
				for (let i = this.boats.length; i < this.all.length; i++) this.away.push(this.all[i]!);
			}
			for (const boat of this.boats) boat.step(this.time);
		}
	}

	near(_time: number, x: number, _y: number, z: number, r: number, out: Offer[]): number {
		let n = 0;
		for (const boat of this.boats) {
			const { now } = boat;
			if (Math.hypot(now.x - x, now.z - z) < r + 2.3) out[n++] = boat;
		}
		return n;
	}

	/** Once round: three landings far apart, then home. */
	tour(boat: Boat): Landing[] {
		const list = [...this.landings].sort((a, b) => a.z - b.z || a.x - b.x);
		if (list.length < 3) return [boat.home];
		const pick = [list.at(-1)!, list[Math.floor(list.length / 2)]!, list[0]!];
		return [...pick.filter((l) => l !== boat.at), boat.home];
	}

	/** The landing a boat reaches first, if it lies free. */
	nearest(boat: Boat): Landing {
		let [best, far] = [boat.home, Infinity];
		for (const to of [boat.home, ...this.landings]) {
			if (this.boats.some((b) => b !== boat && (b.at === to || b.goal === to))) continue;
			if (this.taken(boat, to)) continue;
			const d = this.pilot.far(boat.now.x, boat.now.z, to);
			if (d < far) [best, far] = [to, d];
		}
		return best;
	}

	private taken(but: Boat, { x, z }: Landing): boolean {
		return this.boats.some((b) => b !== but && Math.hypot(b.now.x - x, b.now.z - z) < 4);
	}
}
