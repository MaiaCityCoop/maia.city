// The boat one rows or pedals oneself. How it moves, its oars, its wake and its drops belong to
// play/boats (ride/boating.ts); here it only becomes one more thing to climb into. Until one has
// taken it, it lies at its ropes. Where one leaves it, it stays, and is brought back to its berth
// when nobody is near.
import { LEVEL } from '../../../lake/place';
import type { Pose, Trip } from '../../../move/ride';
import { newCam, newWish, share } from '../../../move/wish';
import { type Berth, BERTHS } from '../../../play/boats/lake/berths';
import { type Float, newFloat } from '../../../play/boats/lake/float';
import { lieAt } from '../../../play/boats/lake/moored';
import type { Boating } from '../../../play/boats/ride/boating';
import type { Craft } from '../../../play/boats/ride/physics';
import type { Offer, Offers, Room, Word } from '../../offer';
import { pedalo } from '../pedalo';
import { rowboat } from '../rowboat';
import { Track } from './track';

/** Slower than this one can get in and out, m/s. */
const STILL = 0.35;
/** Metres one has to be away before somebody brings a boat back. */
const LEFT = 90;
const KEYS = ['x', 'z', 'yaw', 'y', 'pitch', 'roll', 'crank', 'rudder'] as const;
const ARMS = ['sweep', 'dip', 'flat'] as const;
const BOTH = ['a0', 'a1', 'a2', 'b0', 'b1', 'b2'] as const;
type Note = Record<(typeof KEYS)[number] | (typeof BOTH)[number], number>;

const wish = newWish();
const from = newCam();

export class OwnBoat implements Offer {
	readonly id: string;
	readonly kind: string;
	readonly cabins: readonly Room[];

	constructor(
		private readonly all: OwnBoats,
		readonly berthNo: number,
		readonly berth: Berth
	) {
		const hull = berth.kind === 'row' ? rowboat : pedalo;
		this.id = `own-${berthNo}`;
		this.kind = hull.kind;
		this.cabins = [hull.alone];
	}

	/** The boat out on the water, or null while it lies at its ropes. */
	private get craft(): Craft | null {
		return this.all.boating.berth === this.berthNo ? this.all.boating.craft : null;
	}

	lies(time: number): Float {
		return this.craft ?? lieAt(this.berth, this.berthNo, time, this.all.wind.y, this.all.float);
	}

	pose(time: number, _body: number, out: Pose): boolean {
		const f = this.lies(time);
		const c = Math.cos(f.pitch);
		out.x = f.x;
		out.y = LEVEL + f.y;
		out.z = f.z;
		out.fx = Math.sin(f.yaw) * c;
		out.fy = Math.sin(f.pitch);
		out.fz = -Math.cos(f.yaw) * c;
		out.steer = 0;
		out.lean = -f.roll;
		return true;
	}

	trip(_time: number, out: Trip): void {
		out.line = out.to = '';
		out.stop = this.craft ? '' : 'the boat hire';
		out.speed = Math.hypot(this.craft?.v ?? 0, this.craft?.side ?? 0);
		out.doors = this.open() ? 1 : 0;
		out.side = 0;
	}

	open(): boolean {
		const { craft } = this;
		return !craft || (Math.hypot(craft.v, craft.side) < STILL && Math.abs(craft.turn) < 0.25);
	}

	tell(word: Word, time: number): void {
		const { all, craft } = this;
		// One foot out: a hand on the bank or the planks holds the boat, and the oars are let go.
		if (word === 'climbs' && craft && !all.empty) all.sits(false);
		else if (word === 'climbs') all.climbs(this.berthNo, time);
		else if (word === 'in' && craft) all.sits(true);
	}

	work(_seat: number, ahead: number, side: number, dt: number, time: number): void {
		this.all.step(ahead, side, dt, time);
	}
}

export class OwnBoats implements Offers {
	readonly boats: OwnBoat[] = [];
	readonly float = newFloat();
	/** East and south over the water, and `y` how hard it blows: metres a second. */
	readonly wind = { x: 1.2, y: 2, z: 0.8 };
	/** Nobody sits in the boat that is out. */
	empty = true;
	/** Whether the boat of a berth is let to somebody else this hour. */
	absent: (berth: number) => boolean = () => false;
	/** The second up to which the ride has moved, and the last one asked for. */
	private stepped = -1;
	private last = -1;
	private readonly lying: Berth;
	private track = new Track([...KEYS, ...BOTH]);
	private readonly note = {} as Note;

	/** `crewed` are berths whose boats have somebody at the oars; those are not in here. */
	constructor(
		readonly boating: Boating,
		berths: readonly Berth[],
		crewed: (berth: number) => boolean
	) {
		this.lying = { ...berths[0]! };
		berths.forEach((b, i) => {
			if (!crewed(i)) this.boats.push(new OwnBoat(this, i, b));
		});
	}

	/** A foot in a boat: it is cast off, unless it is the one that was left lying here. */
	climbs(no: number, time: number): void {
		const { boating } = this;
		if (boating.berth === no && boating.craft) {
			this.sits(true);
			return;
		}
		this.empty = false;
		// Coming from somewhere it dips and swings under the first steps.
		boating.board(no, time, from);
		// It goes on from how it lay at its ropes.
		const { x, z, yaw, y, pitch, roll } = lieAt(BERTHS[no]!, no, time, this.wind.y, this.float);
		Object.assign(boating.craft!, { x, z, yaw, y, pitch, roll });
		this.track = new Track([...KEYS, ...BOTH]);
	}

	/** Whether somebody is in the boat that is out; without them it lies still. */
	sits(there: boolean): void {
		this.empty = !there;
		this.boating.seated = there ? 1 : 0;
	}

	step(ahead: number, side: number, dt: number, time: number): void {
		const { boating } = this;
		if (dt <= 0 || this.stepped >= time) return;
		this.stepped = time;
		wish.ahead = ahead;
		wish.side = side;
		// To the side alone turns on the spot, one oar ahead and one back.
		wish.spin = ahead ? 0 : side;
		boating.step(wish, dt, time, this.wind);
		const { craft } = boating;
		if (craft) this.track.note(time, this.written(craft));
	}

	private written(c: Craft): Note {
		for (const key of KEYS) this.note[key] = c[key];
		for (let i = 0; i < 6; i++) this.note[BOTH[i]!] = c.oars[i < 3 ? 0 : 1][ARMS[i % 3]!];
		return this.note;
	}

	/** Puts the boat where it was at a second, for a film that plays a journey again. */
	replay(time: number): void {
		const { craft } = this.boating;
		if (!craft || !this.track.knows(time)) return;
		this.track.at(time, this.note);
		for (const key of KEYS) craft[key] = this.note[key];
		for (let i = 0; i < 6; i++) craft.oars[i < 3 ? 0 : 1][ARMS[i % 3]!] = this.note[BOTH[i]!];
	}

	/**
	 * Whoever has the oars moves it, see step(). While one still climbs in, or sits in the stern, it
	 * goes on by itself; and one that was left only bobs.
	 */
	to(time: number): void {
		const { boating, last, lying } = this;
		const { craft, berth } = boating;
		this.last = time;
		if (!craft) return;
		if (!this.empty) {
			if (this.stepped < last) this.step(0, 0, Math.min(time - last, 0.1), last);
			return;
		}
		lying.x = craft.x;
		lying.z = craft.z;
		lying.yaw = craft.yaw;
		const f = lieAt(lying, 900 + berth, time, 0, this.float);
		const k = share(Math.min(time - last, 0.1), 0.4);
		for (const key of ['y', 'pitch', 'roll'] as const) craft[key] += (f[key] - craft[key]) * k;
		craft.v = craft.side = craft.turn = 0;
	}

	near(_time: number, x: number, _y: number, z: number, r: number, out: Offer[]): number {
		const { boating } = this;
		const { craft } = boating;
		if (craft && this.empty && Math.hypot(craft.x - x, craft.z - z) > LEFT) {
			boating.craft = null;
			boating.berth = -1;
		}
		let n = 0;
		for (const boat of this.boats) {
			const mine = boating.berth === boat.berthNo;
			const at = mine && craft ? craft : boat.berth;
			if (!mine && this.absent(boat.berthNo)) continue;
			// One boat is enough for one pair of arms.
			if (!mine && craft && !this.empty) continue;
			if (Math.hypot(at.x - x, at.z - z) < r + 2.3) out[n++] = boat;
		}
		return n;
	}
}
