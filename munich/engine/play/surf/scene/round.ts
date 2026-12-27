// The round of the surfers: waiting, moving up, the jump, the ride, the fall, out of the water and
// back to the end of the queue. Everything follows from the second; nobody remembers anything.
import type { Frame } from '../../../part';
import { DECK, eastAt, landAt, QUEUES, surfaceAt, westAt, ZERO } from '../../../eisbach/plan';
import { newBones, P, POSE, solve, mixPose } from '../body/skeleton';
import type { Figures, Stage } from '../look/figures';
import { OUT, RIDE, WAIT } from '../poses';
import { newRiding, type Riding, ridingAt } from '../ride/path';
import { riderOf, SURFERS, type Surfer } from './cast';
import { between, chance, clamp, drift, ease, swing } from './dice';
import { balance, lookTo, shift, stageAt, step, wait } from './motion';
import {
	ADRIFT,
	beginOf,
	CLIMB,
	type Crowd,
	FALL,
	JUMP,
	lastsOf,
	type Part,
	partOf,
	fellNow,
	riderNow,
	type Side
} from './when';

/** Metres a second back to the queue, dripping. */
const PACE = 1.12;
const POOL: Record<Side, readonly number[]> = {
	east: [0, 1, 2, 3, 4, 5, 6, 7],
	west: [8, 9, 10, 7, 6, 5]
};
type Place = { x: number; z: number; turn: number };
const place = (x: number, z: number, turn: number): Place => ({ x, z, turn });
/** Places of the queues from the plan, and one more at each end for whoever comes back. */
const SPOTS: Record<Side, readonly Place[]> = {
	west: [...QUEUES.west.map((s) => place(s.at[0], s.at[1], s.turn)), place(904.5, -684.0, 1.2)],
	east: [...QUEUES.east.map((s) => place(s.at[0], s.at[1], s.turn)), place(919.05, -688.4, 4.4)]
};
export const groundAt = (x: number, z: number): number =>
	x < 911 && z < DECK.from && z > DECK.to - 0.2 && x > westAt(z) - DECK.wide
		? ZERO + DECK.top
		: landAt(x, z);

const row = new Float64Array(POSE);
const bones = newBones();
const stage: Stage = new Float64Array(12);
const riding: Riding = newRiding();
const part: Part = { rank: 0, since: 0, ride: 0, age: 0 };
/** Where the one who rides is; everybody looks there. */
export const eyesOn = { x: 911.4, y: ZERO + 1, z: -681.5 };

export type Rows = { stand: readonly number[]; ride: readonly number[] };
export type Seen = { x: number; y: number; z: number; size: number };

export class Round {
	/** What the figure of a row is doing now, for whoever adds water to it. */
	readonly now = { ...newRiding(), on: false, age: 0, ride: 0 };
	/** Seconds the round stands still, because somebody else is on the wave. */
	constructor(
		private readonly figures: Figures,
		private readonly rows: Rows,
		/** How fine a figure is at a place, -1 when it is out of sight. */
		private readonly fine: (x: number, y: number, z: number) => number
	) {}

	/** `lend` writes a surfer's colours into a rider's row. */
	update(frame: Frame, time: number, crowd: Crowd, lend: (rider: number, s: number) => void): void {
		const { figures, rows, now } = this;
		for (const r of rows.stand) figures.show(r, -1);
		for (const r of rows.ride) figures.show(r, -1);
		now.on = false;
		const rider = riderNow(time, crowd);
		if (rider) {
			ridingAt(rider.ride, rider.side, time, now);
			Object.assign(now, { on: true, age: time - beginOf(rider.ride) - JUMP, ride: rider.ride });
			eyesOn.x = now.x;
			eyesOn.y = now.y + 1;
			eyesOn.z = now.z;
		} else {
			// Between two rides they look at the wave, or after whoever fell.
			eyesOn.x = 911.6;
			eyesOn.y = ZERO + 0.8;
			eyesOn.z = -682.5;
		}
		const cold = { winter: 1, autumn: 0.4, spring: 0.3, summer: 0 }[frame.air.season];
		for (const side of ['west', 'east'] as const)
			for (let i = 0; i < crowd[side]; i++) {
				const s = POOL[side][i]!;
				partOf(side, i, crowd[side], crowd, time, part);
				this.surfer(side, s, crowd[side], time, cold, lend);
			}
	}

	private surfer(
		side: Side,
		s: number,
		n: number,
		time: number,
		cold: number,
		lend: (rider: number, s: number) => void
	): void {
		const { age, ride } = part;
		const up = JUMP + lastsOf(ride);
		if (age < 1.15) this.leap(side, s, age, ride, time);
		else if (age < up + FALL) this.ride(side, s, age, ride, up, time, lend);
		else if (age < up + FALL + ADRIFT) this.swim(side, s, age - up - FALL, ride, time);
		else if (age < up + FALL + ADRIFT + CLIMB) this.climb(side, s, age - up - FALL - ADRIFT, ride);
		else if (!this.walk(side, s, n, age - up - FALL - ADRIFT - CLIMB, ride, time))
			this.queue(side, s, time, cold);
	}

	private show(rowOf: number): void {
		const fine = this.fine(stage[9]!, stage[10]! + 0.9, stage[11]!);
		this.figures.show(rowOf, fine);
		if (fine >= 0) this.figures.pose(rowOf, solve(row, bones), stage);
	}

	/** Whether somebody hits the water at a second, and where. */
	splash(time: number, crowd: Crowd, out: Riding): boolean {
		const fell = fellNow(time, crowd);
		if (!fell || fell.age < 0.55 || fell.age > 0.95) return false;
		ridingAt(fell.ride, fell.side, fell.end, out);
		out.x += 0.3;
		out.z -= 2.1 * fell.age + 1.4 * fell.age * fell.age;
		out.y = surfaceAt(out.x, out.z, time)?.level ?? ZERO;
		return true;
	}

	/** In the queue; after each jump everybody moves up by one, the front ones first. */
	private queue(side: Side, s: number, time: number, cold: number): void {
		const { rank, since } = part;
		const who = SURFERS[s]!;
		const [to, from] = [
			SPOTS[side][Math.min(rank, SPOTS[side].length - 1)]!,
			SPOTS[side][Math.min(rank + 1, SPOTS[side].length - 1)]!
		];
		const far = Math.hypot(to.x - from.x, to.z - from.z);
		const goes = (since - 2.4 - rank * 0.45) / Math.max(far / 0.75, 0.6);
		const t = ease(goes);
		row.set(WAIT[who.pose]);
		let [x, z] = [between(from.x, to.x, t), between(from.z, to.z, t)];
		const way = Math.atan2(to.x - from.x, -(to.z - from.z));
		const turning = Math.sin(Math.PI * clamp(goes, 0, 1));
		// Who waits talks and looks about; who is next faces the wave.
		const waits = rank > 0 ? 1 : 1 - t;
		const apart = (who.turn ?? 0) * waits;
		const [back, along] = who.aside ?? [0, 0];
		x += (side === 'west' ? -back : back) * waits;
		z += along * waits;
		const own = to.turn + apart + 0.12 * drift(time, s, 0.21);
		const yaw = own + swing(own, way) * Math.min(turning * 1.4, 1) * 0.8;
		if (goes > 0 && goes < 1) step(row, t * far, 0.55 * turning, -1 as const);
		else wait(row, time, s, cold);
		stageAt(stage, x, groundAt(x, z), z, yaw, who.size);
		this.applaud(who, s, time);
		lookTo(
			row,
			stage,
			eyesOn.x,
			eyesOn.y,
			eyesOn.z,
			(0.55 + 0.45 * ease(1.4 * drift(time, s + 40, 0.25) + 0.9)) * (Math.abs(apart) > 1 ? 0.2 : 1)
		);
		this.show(this.rows.stand[s]!);
	}

	/** After a good ride they knock on their boards. */
	private applaud(who: Surfer, s: number, time: number): void {
		const t = part.since - JUMP - lastsOf(part.ride) - 0.4;
		if (who.pose === 'folded' || who.pose === 'hugged' || t < 0 || t > 2.6 || chance(s, 61) < 0.35)
			return;
		const much = ease(t / 0.35) * ease((2.6 - t) / 0.4);
		const left = who.pose === 'underLeft' ? 1 : 0;
		const h = P.hand[left as 0 | 1];
		const side = left ? 1 : -1;
		const knock = 0.05 * Math.max(Math.sin(time * 17 + s), 0);
		row[h]! += (side * -0.1 - row[h]!) * much;
		row[h + 1]! += (1.08 - row[h + 1]!) * much;
		row[h + 2]! += (-0.27 - knock - row[h + 2]!) * much;
	}

	/** Two steps to the edge, the board goes down on the water, and on to it. */
	private leap(side: Side, s: number, age: number, ride: number, time: number): void {
		const who = SURFERS[s]!;
		const from = SPOTS[side][0]!;
		ridingAt(ride, side, beginOf(ride) + 1.2, riding);
		const edge = side === 'west' ? westAt(from.z) - 0.22 : eastAt(from.z) + 0.2;
		const [walk, fly] = [ease(age / 0.55), clamp((age - 0.5) / 0.65, 0, 1)];
		const t = ease(fly);
		const x = between(between(from.x, edge, walk), riding.x, fly);
		const z = between(from.z, riding.z, fly);
		const ground = groundAt(from.x, from.z);
		const y = between(ground, riding.y, fly) + 0.42 * Math.sin(Math.PI * fly);
		mixPose(WAIT[who.pose], RIDE.low, t, row);
		// The board is there first.
		const lead = Math.min(ease(fly * 1.7), 1);
		for (let i = 0; i < 6; i++) row[P.thing + i] = between(WAIT[who.pose][P.thing + i]!, 0, lead);
		row[P.thing + 1]! -= (y - riding.y) * lead;
		shift(row, 0, -0.07 * walk * (1 - fly), 0);
		if (age < 0.55) step(row, walk * 0.5, 0.6 * Math.sin(Math.PI * walk), -1);
		const yaw = from.turn + swing(from.turn, riding.yaw) * t;
		stageAt(stage, x, y, z, yaw, who.size, 0.1 * Math.sin(Math.PI * fly));
		lookTo(row, stage, riding.x, riding.y, riding.z, 1 - fly);
		this.show(this.rows.stand[s]!);
		void time;
	}

	private ride(
		side: Side,
		s: number,
		age: number,
		ride: number,
		up: number,
		time: number,
		lend: (rider: number, s: number) => void
	): void {
		const who = SURFERS[s]!;
		const falls = clamp((age - up) / FALL, 0, 1);
		ridingAt(ride, side, Math.min(time, beginOf(ride) + up), riding);
		const lands = 1 - ease((age - 1.15) / 0.7);
		mixPose(RIDE.low, RIDE.tall, riding.tall * (1 - lands), row);
		mixPose(row, RIDE.reach, 0.9 * riding.reach * (1 - lands), row);
		shift(row, 0, -0.1 * lands, 0, 0.5);
		balance(row, riding, time, ride);
		// Eyes are where the board will be, so in a turn they already look back.
		const ahead = clamp(riding.going + 1.3 * riding.turning, -1.5, 1.5) * 1.6;
		const thing = P.thing;
		row[thing] = row[thing + 1] = row[thing + 2] = row[thing + 3] = 0;
		row[thing + 4] = -riding.pitch;
		row[thing + 5] = riding.roll;
		let { x, y, z } = riding;
		let [lean, roll] = [0, 0];
		if (falls > 0) {
			const t = ease(falls);
			mixPose(row, OUT.thrown, Math.min(t * 1.5, 1), row);
			[x, z] = [x + 0.25 * falls, z - 2.1 * falls - 1.4 * falls * falls];
			y += 0.35 * Math.sin(Math.PI * Math.min(falls * 1.2, 1)) - 1.75 * falls * falls;
			[lean, roll] = [-0.9 * t, 0.7 * t * (chance(ride, 21) > 0.5 ? 1 : -1)];
			row[thing] = 0.5 * t;
			row[thing + 1] = 0.75 * Math.sin(Math.PI * falls * 0.7) + falls * falls * 0.5;
			row[thing + 2] = -0.6 * t;
			row[thing + 4]! -= 1.3 * t;
			row[thing + 5]! += 2.1 * t;
		}
		stageAt(stage, x, y, z, riding.yaw, who.size, lean, roll);
		lookTo(row, stage, x + ahead, y + 0.7, z + 1.6, 0.85 * (1 - falls));
		const rider = riderOf(who);
		lend(rider, s);
		this.show(this.rows.ride[rider]!);
	}

	/** Where the water carries whoever fell, `t` seconds after going under. */
	private adrift(side: Side, ride: number, t: number, out: { x: number; z: number }): void {
		ridingAt(ride, side, beginOf(ride) + JUMP + lastsOf(ride), riding);
		const from = [riding.x + 0.25, riding.z - 3.5] as const;
		const z = from[1] - (12.5 + 2.5 * chance(ride, 22)) * (1 - Math.max(1 - t / ADRIFT, 0) ** 1.6);
		const bank = side === 'west' ? westAt(z) + 0.4 : eastAt(z) - 0.4;
		out.x = between(from[0], bank, ease((t - 1.2) / (ADRIFT - 1.4)));
		out.z = z;
	}
	private swim(side: Side, s: number, t: number, ride: number, time: number): void {
		// A while there is nothing to see but foam.
		if (t < 0.8) return;
		this.adrift(side, ride, t, spot);
		const { x, z } = spot;
		this.adrift(side, ride, t + 0.2, spot);
		row.set(OUT.swim);
		const stroke = time * 5.2;
		row[P.hand[0]]! += 0.12 * Math.cos(stroke);
		row[P.hand[0] + 1]! += 0.16 * Math.max(Math.sin(stroke), -0.4);
		row[P.hand[0] + 2]! += 0.24 * Math.cos(stroke);
		const level = surfaceAt(x, z, time)?.level ?? ZERO;
		const rise = 0.4 * ease((1.5 - t) / 0.7) + 0.05 * Math.sin(time * 4.1);
		const flow = Math.atan2(spot.x - x, -(spot.z - z));
		const bank = side === 'west' ? -Math.PI / 2 : Math.PI / 2;
		const yaw = flow + swing(flow, bank) * (0.35 + 0.5 * ease((t - 3) / 2));
		stageAt(stage, x, level - 1.27 - rise, z, yaw, SURFERS[s]!.size);
		row[P.thing + 1]! += rise;
		this.show(this.rows.stand[s]!);
	}

	private climb(side: Side, s: number, t: number, ride: number): void {
		const who = SURFERS[s]!;
		this.adrift(side, ride, ADRIFT, spot);
		const { z } = spot;
		const out = side === 'west' ? -1 : 1;
		const edge = side === 'west' ? westAt(z) : eastAt(z);
		const u = t / CLIMB;
		const keys = [OUT.swim, OUT.press, OUT.crouch, WAIT[who.pose]] as const;
		const k = Math.min(Math.floor(u * 3), 2);
		const f = ease(u * 3 - k);
		mixPose(keys[k]!, keys[k + 1]!, f, row);
		// The foot that hung in the water is over the kerb before the body is.
		if (k === 1) row[P.foot[1] + 1] = between(OUT.press[P.foot[1] + 1]!, 0.12, ease(f * 2.6));
		const x = edge + out * between(-0.4, 0.42, ease(u * 1.5));
		const kerb = groundAt(edge + out * 0.4, z);
		const y = k === 0 ? between(ZERO - 1.33, kerb, f) : kerb;
		stageAt(stage, x, y, z, (out * Math.PI) / 2 + (k === 2 ? out * 1.2 * f : 0), who.size);
		this.show(this.rows.stand[s]!);
	}

	/** Back along the kerb; true for as long as it takes. */
	private walk(side: Side, s: number, n: number, t: number, ride: number, time: number): boolean {
		const who = SURFERS[s]!;
		this.adrift(side, ride, ADRIFT, spot);
		const end = SPOTS[side][Math.min(n - 1, SPOTS[side].length - 1)]!;
		const start = side === 'west' ? westAt(spot.z) - 0.42 : eastAt(spot.z) + 0.42;
		const way =
			side === 'west'
				? [start, spot.z, 902.85, -688.6, 904.7, -684.9, end.x, end.z]
				: [start, spot.z, eastAt(-690) + 0.5, -690, end.x, end.z];
		const total = along(way, 1e9, here_);
		const gone = t * PACE;
		if (gone > total) return false;
		along(way, gone, here_);
		const { x, z } = here_;
		along(way, Math.min(gone + 0.45, total), here_);
		const yaw = Math.atan2(here_.x - x, z - here_.z + 1e-6);
		row.set(WAIT[who.pose]);
		step(row, gone, 1, who.pose === 'underLeft' ? 1 : 0);
		const settle = ease((total - gone) / 0.8);
		stageAt(stage, x, groundAt(x, z), z, end.turn + swing(end.turn, yaw) * settle, who.size);
		lookTo(row, stage, eyesOn.x, eyesOn.y, eyesOn.z, 0.5 + 0.4 * drift(time, s, 0.3));
		this.show(this.rows.stand[s]!);
		return true;
	}
}
const spot = { x: 0, z: 0 };
const here_ = { x: 0, z: 0 };
/** Goes `gone` metres along a line of x, z, x, z …; gives back how long it is. */
function along(way: readonly number[], gone: number, out: { x: number; z: number }): number {
	let long = 0;
	for (let i = 0; i + 3 < way.length; i += 2) {
		const [x, z, u, w] = [way[i]!, way[i + 1]!, way[i + 2]!, way[i + 3]!];
		const d = Math.hypot(u - x, w - z);
		if (gone >= long && gone <= long + d) {
			const t = (gone - long) / d;
			out.x = between(x, u, t);
			out.z = between(z, w, t);
		}
		long += d;
	}
	return long;
}
