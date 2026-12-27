// Many passengers on the lines at once, each with a will of their own: one sits, one holds a pole,
// one walks about while it brakes, one comes too late and sees the door shut. For the gates.
import { chance } from '../traffic/sim/kinds';
import { newPose, outward, type Trip } from '../move/ride';
import { landing } from './landing';
import type { Offer, Offers } from './offer';
import type { Town } from './travel';
import { Trial } from './trial';

/** Seconds a journey may last at most, with the wait for the next stop. */
const LASTS = 1500;

const pose = newPose();
const trip: Trip = { line: '', to: '', stop: '', speed: 0, doors: 0, side: 0 };
const spot = { x: 0, y: 0, z: 0 };
const sill = { x: 0, y: 0, z: 0 };

/** Everything of a kind that stands somewhere with an open door, and the place before that door. */
export type Stop = { ride: Offer; x: number; y: number; z: number; yaw: number };

export function stopsOf(
	offers: Offers,
	kind: string,
	at: readonly (readonly number[])[],
	reach: number,
	time: number,
	town: Town,
	pick: number
): Stop[] {
	const out: Stop[] = [];
	const list: Offer[] = [];
	for (const [x, y, z] of at) {
		const n = offers.near(time, x!, y!, z!, reach, list);
		for (const ride of list.slice(0, n)) {
			ride.trip(time, trip);
			if (ride.kind !== kind || trip.doors < 0.95) continue;
			const body = Math.floor(chance(pick, 1) * ride.cabins.length);
			const room = ride.cabins[body]!;
			const doors = room.doors.filter((d) => trip.side === 0 || d.side === trip.side);
			const door = doors[Math.floor(chance(pick, 2) * doors.length)];
			if (!door || !ride.pose(time, body, pose)) continue;
			if (!landing(pose, door, room, time, town, spot)) continue;
			outward(pose, door.at[0], door.at[1], door.at[2], sill);
			const [dx, dz] = [sill.x - spot.x, sill.z - spot.z];
			out.push({ ride, ...spot, yaw: Math.atan2(dx, -dz) });
		}
	}
	return out;
}

export class Commuter {
	readonly go: Trial;
	readonly wrong: string[] = [];
	/** Stood before a door that shut, and was still outside. */
	missed = false;
	/** Rode at least to the next stop and stands on its platform. */
	there = false;
	/** Seconds with a hand on a pole while it ran, and metres walked inside. */
	held = 0;
	walked = 0;
	/** Saw the vehicle from over the roofs, and came back to the seat. */
	above = false;
	done = false;
	private readonly late: boolean;
	private readonly born: number;
	private ran = false;
	private running = 0;
	private pressed = false;
	/** Seconds the door has been open for somebody outside. */
	private open = 0;
	private inside = { left: 0, ahead: 0 };

	constructor(
		readonly stop: Stop,
		readonly seed: number,
		private readonly town: Town,
		time: number,
		dt: number
	) {
		this.go = new Trial(town, time, stop, dt);
		this.born = time;
		this.late = chance(seed, 3) < 0.2;
	}

	step(): void {
		const { go, stop, seed } = this;
		const { on, say } = go.t;
		stop.ride.trip(go.time, trip);
		const { doors, speed } = trip;
		let act = false;
		const wish = { ahead: 0, side: 0, turn: 0 };
		if (!on && go.seen.kinds.length) {
			this.out();
			return;
		}
		if (!on) {
			if (doors > 0.95) this.open += go.dt;
			// Whoever is late starts when the door does, too; the pavement may be some steps away.
			const starts = !this.late || doors < 0.999;
			act = say.does === 'board' && starts;
			if (say.does !== 'board' && starts) wish.ahead = 0.6;
			if (speed > 1 || go.time - this.born > 90) {
				this.missed = this.done = true;
				if (!this.late && this.open > 5) this.wrong.push(`${seed}: did not get in`);
			}
		} else {
			if (speed > 2) this.ran = true;
			const mood = chance(seed, 4);
			// The one key offers a seat first; from there one asks to be let out.
			const asks = say.does === 'stop' || (say.does === 'sit' && !!on.ride.tell);
			if (this.ran && (say.does === 'leave' || asks)) act = true;
			else if (mood < 0.35) act = say.does === 'sit' && !on.climb;
			else if (mood < 0.75) {
				// Up and down the car, a turn now and then.
				const beat = Math.floor((go.time - this.born) / 3);
				wish.ahead = chance(seed, beat, 5) < 0.6 && doors < 0.1 ? 1 : 0;
				wish.turn = chance(seed, beat, 6) < 0.3 ? 0.04 : 0;
			}
			// One in six looks at it all from above on the way.
			if (this.ran && chance(seed, 7) < 0.17) {
				this.running += go.dt;
				if (go.peeks(this.running)) this.above = true;
				if (this.running < 9) act = false;
			}
			if (on.holds && speed > 1) this.held += go.dt;
			this.walked += Math.hypot(on.left - this.inside.left, on.ahead - this.inside.ahead);
			Object.assign(this.inside, { left: on.left, ahead: on.ahead });
		}
		// What the key does shows a step later: nobody presses twice.
		act &&= !this.pressed;
		this.pressed = act;
		go.step({ act, ...wish });
		this.wrong.push(...go.seen.wrong.splice(0).map((w) => `${seed}: ${w}`));
		if (go.time - this.born > LASTS) {
			this.wrong.push(`${seed}: never got off`);
			this.done = true;
		}
	}

	/** Back on the ground: on a floor, clear of every wall, not under a wheel. */
	private out(): void {
		const { go, town, seed } = this;
		const foot = go.seen.feet[0]!;
		const { space } = town;
		this.done = true;
		// One who was half through a shutting door has stepped back.
		if (!this.ran) {
			this.missed = true;
			return;
		}
		if (Math.abs(space.floor(foot.x, foot.y, foot.z) - foot.y) > 0.05)
			this.wrong.push(`${seed}: out in the air`);
		if (!space.free(foot.x, foot.y, foot.z, 0.18, 1.7)) this.wrong.push(`${seed}: out in a wall`);
		if (town.busy?.(foot.x, foot.z, go.time, 0.5)) this.wrong.push(`${seed}: out under a wheel`);
		this.there = this.wrong.length === 0;
	}
}

/** What became of `count` passengers of one kind, one after the other from a second on. */
export function commute(
	/** Everybody asks the lines for themselves: a word to the driver is theirs alone. */
	lines: () => Offers,
	kind: string,
	at: readonly (readonly number[])[],
	plain: Omit<Town, 'offers'>,
	{ count, dt, reach, from = 300 }: { count: number; dt: number; reach: number; from?: number }
) {
	const out = {
		there: 0,
		missed: 0,
		held: 0,
		walked: 0,
		above: 0,
		jump: 0,
		worst: '',
		wrong: [] as string[]
	};
	const now: Commuter[] = [];
	const offers = lines();
	const town: Town = { ...plain, offers: [offers] };
	const last = new Map<string, number>();
	const every = Math.round(0.5 / dt);
	let [seed, time] = [0, from];
	for (let n = 0; seed < count || now.length; n++) {
		time += dt;
		offers.to(time, town.air.hour);
		if (seed < count && n % every === 0)
			for (const stop of stopsOf(offers, kind, at, reach, time, town, seed)) {
				// Not two at one door at once.
				if (time - (last.get(stop.ride.id) ?? -9) < 0.4) continue;
				last.set(stop.ride.id, time);
				now.push(new Commuter(stop, seed++, { ...town, offers: [lines()] }, time, dt));
				break;
			}
		for (let i = now.length - 1; i >= 0; i--) {
			const one = now[i]!;
			one.step();
			if (!one.done) continue;
			now.splice(i, 1);
			if (one.there) out.there++;
			if (one.missed) out.missed++;
			if (one.held > 2) out.held++;
			if (one.walked > 5) out.walked++;
			if (one.above) out.above++;
			const { jump, at: when } = one.go.seen;
			if (jump > out.jump) out.worst = `${one.seed} at ${when.toFixed(2)}`;
			out.jump = Math.max(out.jump, jump);
			out.wrong.push(...one.wrong);
		}
		if (time > from + 6000 || out.wrong.length > 9) break;
	}
	return { ...out, until: time };
}

/** The nearest open door of a kind around a place, for one passenger alone. */
export function commuteStop(
	offers: Offers,
	kind: string,
	at: readonly number[],
	reach: number,
	time: number,
	town: Town
): Stop | null {
	let [best, far]: [Stop | null, number] = [null, Infinity];
	for (let pick = 0; pick < 24; pick++)
		for (const stop of stopsOf(offers, kind, [at], reach, time, town, pick)) {
			const d = Math.hypot(stop.x - at[0]!, stop.z - at[2]!);
			if (d < far) [best, far] = [stop, d];
		}
	return best;
}
