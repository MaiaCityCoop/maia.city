// Everybody aboard one tram or bus, as the stops go by: most stay as they are, some get up when the
// next stop is near, get off when the doors open, and others get on. Who that is, is known from the
// number of the stop alone (fellows.ts); here only the seconds are kept at which they began.
import { onLeg, placed, placesIn } from '../fellows';
import { inward, newPose, newTrip, outward, type Ride } from '../ride';
import { aside, middleOf } from './aside';
import { DOES } from './poses';
import type { Strays } from './strays';
import { bodyOf, type Fellow, standOf } from './who';
import { before, enters, leaves, longOf, type Move, newMove, type Point, type Way } from './walks';

/** What a foot needs to know of the street: its height, and whether somebody fits there. */
export type Kerb = {
	floor(x: number, y: number, z: number): number;
	free(x: number, y: number, z: number, wide: number, tall: number): boolean;
};
type Act = { off: boolean; who: Fellow; way: Way; from: number; opens: number };

/** Metres before a stop at which whoever gets off gets up, and seconds between two in one door. */
const RISES = 70;
const APIECE = 0.95;
/** Seconds after which a gap in what was seen is a cut: nobody is caught in the middle of it. */
const CUT = 2.5;
/** Metres out from the sill to where one turns along the vehicle, and on from there: those who
 * come are near already, those who go are seen for longer. */
const [OUT, COMES, GOES] = [1.05, 6.5, 16];
/** Metres between two looks at whether the pavement is free. */
const STEP = 0.75;
/** As in fellows.ts: a place's number within all bodies. */
const EACH = 64;

const pose = newPose();
const trip = newTrip();
const spot = { x: 0, y: 0, z: 0 };
const move = newMove();

export class Party {
	private leg = -1;
	private opened = false;
	private last = -Infinity;
	private readonly acts = new Map<number, Act>();

	constructor(
		readonly ride: Ride,
		private readonly strays?: Strays
	) {}

	/** Brings them to a second of the city. */
	to(time: number, kerb: Kerb | null): void {
		const { ride, acts } = this;
		ride.trip(time, trip);
		const leg = trip.leg ?? 0;
		const cut = time < this.last || time - this.last > CUT;
		if (leg !== this.leg) {
			if (cut || leg !== this.leg + 1 || !this.opened) acts.clear();
			else this.shut(time);
			this.leg = leg;
			this.opened = false;
		}
		const open = trip.doors > 0.6 && trip.speed < 0.1;
		if (cut) {
			acts.clear();
			this.opened = open;
		} else if (!this.opened && trip.leg !== undefined) {
			if (open) {
				this.off(time, null);
				this.opened = true;
				this.strays?.stands(ride, time);
				this.comes(time, kerb);
			} else if ((trip.goal ?? Infinity) < RISES && trip.speed > 0.5) this.off(time, null);
		}
		if (this.opened && trip.speed > 0.4) this.shut(time);
		this.last = time;
		onLeg(ride.id, this.base);
	}

	/** Those aboard are the ones of this stretch: after the doors have opened, of the next one. */
	private get base(): number {
		return this.leg + (this.opened ? 1 : 0);
	}

	/** Whoever has no place any more after this stop gets up, each of them once. */
	private off(time: number, kerb: Kerb | null): void {
		const { ride, leg, acts } = this;
		ride.cabins.forEach((_, body) => {
			const next = placed(ride, body, leg + 1);
			placed(ride, body, leg).forEach((who, place) => {
				if (!who || next[place] || acts.has(body * EACH + place)) return;
				const way = this.way(body, who, kerb, time, GOES);
				// A child gets off the lap first.
				const from = time + (who.holds ? 2.2 : 0);
				acts.set(body * EACH + place, { off: true, who, way, from, opens: Infinity });
			});
		});
	}

	/** The doors are open: first those inside get out, then the others come in. */
	private comes(time: number, kerb: Kerb | null): void {
		const { ride, leg, acts } = this;
		const queue = new Map<number, number>();
		const turn = (body: number, act: Pick<Act, 'way' | 'who'>) => {
			// A dog goes at the heels of its person.
			const ahead = acts.get(body * EACH + (act.who.with ?? -1));
			if (act.who.with !== undefined && ahead) return ahead.opens + 0.5;
			const door = body * EACH + Math.round(act.way.path.at(-2)![2] * 4);
			const n = queue.get(door) ?? 0;
			queue.set(door, n + 1);
			return time + 0.4 + n * APIECE;
		};
		for (const [key, act] of acts) {
			if (!act.off) continue;
			const body = Math.floor(key / EACH);
			act.way = this.way(body, act.who, kerb, time, GOES);
			act.opens = turn(body, act);
		}
		ride.cabins.forEach((_, body) => {
			const was = placed(ride, body, leg);
			placed(ride, body, leg + 1).forEach((who, place) => {
				if (!who || was[place]) return;
				const way = this.way(body, who, kerb, time, COMES);
				const act = { off: false, who, way, from: time + 0.35 * (place % 3), opens: 0 };
				act.opens = turn(body, act) + (who.lap === undefined ? 0.4 : 3.2);
				acts.set(body * EACH + place, act);
			});
		});
	}

	/** It drives: whoever is outside now stays there and walks on. */
	private shut(time: number): void {
		const { ride, acts } = this;
		for (const [key, act] of acts) {
			const body = Math.floor(key / EACH);
			(act.off ? leaves : enters)(act.way, act.from, act.opens, time, move);
			if (Math.abs(move.x) < ride.cabins[body]!.width / 2 - 0.05) continue;
			if (move.there)
				this.strays?.take(ride, body, act.who, act.way, [move.x, move.y, move.z], time);
			acts.delete(key);
		}
	}

	/** From a place aboard to the door next to it and out along the pavement. */
	private way(body: number, who: Fellow, kerb: Kerb | null, time: number, far: number): Way {
		const { ride } = this;
		const cabin = ride.cabins[body]!;
		const { up, half } = cabin.floor;
		const stand = standOf(who, up);
		const { scale, beat } = bodyOf(who);
		const start: Point = who.stands ? [stand.x, up, stand.z] : before({ ...stand, y: up }, scale);
		const doors = [...cabin.doors].sort(
			(a, b) => Math.abs(a.at[2] - who.ahead) - Math.abs(b.at[2] - who.ahead)
		);
		const door = doors[0]!;
		const [sill, z] = [door.at[0], door.at[2] + (who.place % 2 ? 0.18 : -0.18)];
		const aisle = aisleOf(body, ride);
		const inner = door.side * (half - 0.45);
		const path: Point[] = [start];
		if (Math.abs(start[2] - z) > 0.7) path.push([aisle, up, start[2]], [aisle, up, z]);
		path.push([inner, up, z]);
		const waits = longOf(path);
		const { low, dir, on } = this.pavement(body, [sill, z], door.side, kerb, time, far);
		const out = sill + door.side * OUT;
		path.push([sill + door.side * 0.1, up, z], [sill + door.side * 0.45, low, z], [out, low, z]);
		const outside = longOf(path);
		path.push([out + door.side * 0.25, low, z + dir * on]);
		return { stand, sits: !who.stands, lift: who.lift, path, waits, outside, scale, beat };
	}

	/** How low the pavement is, and which way along it there is more room to walk. */
	private pavement(
		body: number,
		[sill, z]: [number, number],
		side: number,
		kerb: Kerb | null,
		time: number,
		most: number
	): { low: number; dir: number; on: number } {
		const plain = { low: 0.14, dir: z % 1 > 0.5 ? 1 : -1, on: most };
		if (!kerb || !this.ride.pose(time, body, pose)) return plain;
		const at = (ahead: number) => {
			outward(pose, sill + side * (OUT + 0.1), 0.35, ahead, spot);
			const y = kerb.floor(spot.x, spot.y, spot.z);
			const free = Math.abs(y - spot.y) < 0.8 && kerb.free(spot.x, y, spot.z, 0.25, 1.7);
			return { y, free };
		};
		const { y } = at(z);
		outward(pose, sill + side * OUT, 0.35, z, spot);
		const low = Math.abs(y - spot.y) < 0.8 ? inward(pose, spot.x, y, spot.z, spot).y : plain.low;
		const [a, b] = [1, -1].map((dir) => {
			let far = 0;
			while (far < most && at(z + dir * (far + STEP)).free) far += STEP;
			return far;
		}) as [number, number];
		const dir = a === b ? plain.dir : a > b ? 1 : -1;
		return { low, dir, on: Math.max(a, b, 1.5) };
	}

	/** Who has a place now, and where they are this second; null when it is empty. */
	at(body: number, place: number, time: number): { who: Fellow; move: Move | null } | null {
		const key = body * EACH + place;
		const act = this.acts.get(key);
		if (act) {
			(act.off ? leaves : enters)(act.way, act.from, act.opens, time, move);
			// A dog has four legs to walk on.
			if (act.who.person.kind === 'dog')
				move.does = move.does === DOES.walk ? DOES.trots : DOES.stays;
			if (!move.done) {
				if (!move.there) return null;
				this.goesRound(body, act);
				return { who: act.who, move };
			}
			this.acts.delete(key);
		}
		const who = placed(this.ride, body, this.base)[place];
		return who ? { who, move: null } : null;
	}

	/** Whoever walks goes round the places of those in the same body who stand and stay. */
	private goesRound(body: number, { way, who }: Act): void {
		if (move.does !== DOES.walk && move.does !== DOES.stand) return;
		const { ride, base, acts } = this;
		const still = placed(ride, body, base).filter(
			(f, place) => f !== who && !acts.get(body * EACH + place)?.off
		);
		const [x, , z] = way.path[0]!;
		const far = Math.hypot(move.x - x, move.z - z);
		aside(move, still, aisleOf(body, ride), ride.cabins[body]!.floor.half, Math.min(far / 0.6, 1));
	}

	/** Whether somebody is on their feet between their place and the street. */
	get busy(): number {
		return this.acts.size;
	}
}

const aisles = new Map<string, number>();
/** The middle of the way through one body. */
function aisleOf(body: number, ride: Ride): number {
	const key = `${ride.kind} ${ride.cabins.length} ${body}`;
	let x = aisles.get(key);
	if (x === undefined) {
		const cabin = ride.cabins[body]!;
		aisles.set(key, (x = middleOf(placesIn(cabin), cabin.floor.half)));
	}
	return x;
}
