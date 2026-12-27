// How a flock spends its eight minutes: it goes from stop to stop behind whoever leads, spreads out
// where it stays, and everyone finds something to do. Worked out once, step by step, with nothing
// but the place and the birds' own numbers; ways/track.ts then only reads what came out.
import { chance } from '../../../people/random';
import { type Act, actNumber } from '../birds/acts';
import type { Aloft } from '../../../mould/aloft';
import { BODY, type Company, type Near, round } from './company';
import { aloft, type Flight, type Leap } from './flight';
import { type Habit, LAND, type Mood, WATER } from './habits';
import { type Leg, legAt, timetable, wrap } from './legs';
import { LOOP, PER_SAMPLE, SAMPLES, STEP, type Track } from './track';

export type Pt = readonly [number, number];
export type Stop = {
	at: Pt;
	/** Seconds it stays, and how far it spreads there, in metres. */
	stay: number;
	wide: number;
	mood: Mood;
	/** Metres a second on the way to the next stop. */
	pace?: number;
	/** It does not swim to the next stop but flies there, over these places. */
	fly?: Flight;
	/** The way it looks while it stands about: 0 north, a quarter turn east. */
	face?: number;
};
export type Member = {
	kind: number;
	size: number;
	/** Watches over the others: head up most of the time. */
	guard?: boolean;
	/** 1 is a chick in its first grey coat, 0 is grown. */
	young?: number;
	/** Dives instead of dipping. */
	diver?: boolean;
	/** Metres it keeps from others, and the depth in which it no longer stands. */
	room: number;
	wade: number;
	walk: number;
	swim: number;
};
export type FlockPlan = {
	name: string;
	members: readonly Member[];
	stops: readonly Stop[];
	/** Second of its loop at which second 0 of the lake falls. */
	shift: number;
	/** Metres between two birds that go in file. */
	gap: number;
	seed: number;
	/** Never leaves the ground, or never leaves the water. */
	only?: 'land' | 'water';
};
export type Ground = {
	/** Metres to the bank, negative in the water. */
	toBank: (x: number, z: number) => number;
	height: (x: number, z: number) => number;
	level: number;
	/** What stands on the shore, and the flocks that have found their ways already. */
	company?: Company;
	/** For those who fly over the shore. */
	crowns?: Aloft;
};
const ALONE: Near = { fixed: [], others: [] };

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const FREE = [0, 0] as const;
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};

export type Body = {
	x: number;
	z: number;
	/** Metres over the water while it flies. */
	up: number;
	heading: number;
	gone: number;
	vx: number;
	vz: number;
};

class Walker {
	readonly body: Body;
	readonly acts: { from: number; act: Act }[] = [];
	private until = -1;
	private act: Act = 'go';
	private spot: [number, number] = [0, 0];
	private turn = 0;
	private leap: Leap | null = null;
	private readonly wish = [0, 0];

	constructor(
		readonly member: Member,
		readonly i: number,
		readonly plan: FlockPlan,
		start: Pt
	) {
		this.body = { x: start[0], z: start[1], up: 0, heading: i, gone: 0, vx: 0, vz: 0 };
	}

	private dice = (n: number) => chance(this.plan.seed * 131 + this.i * 17 + this.turn * 7, n);

	/** Something new to do, once the last thing is over. */
	private choose(t: number, leg: Leg, wet: boolean, record: boolean): void {
		if (!leg.stop) {
			this.set('go', t, record);
			this.until = -1;
			return;
		}
		if (t < this.until && this.until > 0) return;
		this.turn++;
		const habit = (wet ? WATER : LAND)[leg.mood];
		const { guard, diver } = this.member;
		const often = (h: Habit[number]) =>
			h[1] * (guard ? (h[0] === 'alert' ? 9 : h[0] === 'sleep' ? 0 : 1) : 1);
		let left = this.dice(1) * habit.reduce((a, h) => a + often(h), 0);
		const [act, , least, most] = habit.find((h) => (left -= often(h)) < 0) ?? habit[0]!;
		const dives = diver && (act === 'upend' || act === 'dip');
		const lasts = dives ? 7 + 9 * this.dice(2) : least + (most - least) * this.dice(2);
		this.set(dives ? 'dive' : act, t, record);
		this.until = t + lasts;
		const wide = leg.stop.wide;
		const [a, r] = [this.dice(3) * Math.PI * 2, Math.sqrt(this.dice(4)) * wide];
		this.spot = [Math.cos(a) * r, Math.sin(a) * r];
	}

	private set(act: Act, t: number, record: boolean): void {
		if (act === this.act && this.acts.length) return;
		this.act = act;
		if (record) this.acts.push({ from: t, act });
	}

	/** Where it wants to be: in file behind the leader, or on a spot of its own at the stop. */
	private goal(legs: Leg[], t: number, leg: Leg, pace: number): [number, number, number] {
		const late = wrap(t - (this.i * this.plan.gap) / pace);
		const mine = legAt(legs, late);
		if (leg.stop && mine.stop) {
			const [x, z] = leg.stop.at;
			const busy =
				this.act === 'preen' || this.act === 'sleep' || this.act === 'rest' || this.act === 'flap';
			if (busy) return [this.body.x, this.body.z, 0];
			const slow = this.act === 'graze' ? 0.3 : this.act === 'peck' ? 0.5 : 0.75;
			return [x + this.spot[0], z + this.spot[1], slow];
		}
		const f = clamp((late - mine.from) / Math.max(mine.to - mine.from, 1e-3), 0, 1);
		const side = Math.sin(t * 0.21 + this.i * 2.1) * this.member.room * 0.35;
		const [dx, dz] = [mine.b[0] - mine.a[0], mine.b[1] - mine.a[1]];
		const l = Math.hypot(dx, dz) || 1;
		return [mine.a[0] + dx * f - (dz / l) * side, mine.a[1] + dz * f + (dx / l) * side, 1.3];
	}

	step(
		legs: Leg[],
		t: number,
		others: Walker[],
		ground: Ground,
		near: Near,
		dt: number,
		record: boolean
	): void {
		const { body: b, member, wish } = this;
		if (this.flies(legs, t, dt, record)) return;
		const leg = legAt(legs, t);
		const wet = ground.toBank(b.x, b.z) < -0.35;
		this.choose(t, leg, wet, record);
		const pace = wet ? member.swim : member.walk;
		const [gx, gz, eager] = this.goal(legs, t, leg, pace);
		let [wx, wz] = [gx - b.x, gz - b.z];
		const far = Math.hypot(wx, wz);
		// Close enough is good enough: nobody shuffles about for a hand's breadth.
		const want = far < 0.12 ? 0 : Math.min(far * 0.8, pace * eager);
		if (far > 0) {
			wx *= want / far;
			wz *= want / far;
		}
		for (const o of others) {
			if (o === this) continue;
			const dx = b.x - o.body.x;
			const dz = b.z - o.body.z;
			const room = (member.room + o.member.room) / 2;
			if (dx * dx + dz * dz > room * room) continue;
			const d = Math.hypot(dx, dz) || 0.01;
			const push = ((room - d) / room) * pace * 0.9;
			wx += (dx / d) * push;
			wz += (dz / d) * push;
		}
		const [kx, kz] = this.plan.only ? this.keep(ground, b) : FREE;
		[wish[0], wish[1]] = [wx + kx, wz + kz];
		round(near.fixed, b, member.room, wish);
		this.move(wish[0]!, wish[1]!, pace, wet, dt);
		if (leg.stop && leg.face !== undefined && far < 0.4) b.heading += (leg.face - b.heading) * dt;
	}

	/** In the air, if this is the leg for it; whoever is further back in file starts later. */
	private flies(legs: Leg[], t: number, dt: number, record: boolean): boolean {
		const late = wrap(t - this.i * 0.32);
		const leg = legAt(legs, late);
		if (!leg.fly || (!this.leap && late - leg.from > 1)) {
			this.leap = null;
			this.body.up = 0;
			return false;
		}
		this.leap ??= aloft(this.body, leg.fly, leg.b, this.i, leg.to - leg.from);
		this.set(this.leap.go(this.body, late - leg.from, dt), t, record);
		this.until = -1;
		return true;
	}

	private keep(ground: Ground, b: Body): readonly [number, number] {
		const sign = this.plan.only === 'water' ? 1 : -1;
		const off = ground.toBank(b.x, b.z) * sign;
		if (off < -0.7) return FREE;
		const e = 0.4;
		const gx = (ground.toBank(b.x + e, b.z) - ground.toBank(b.x - e, b.z)) * sign;
		const gz = (ground.toBank(b.x, b.z + e) - ground.toBank(b.x, b.z - e)) * sign;
		const l = Math.hypot(gx, gz) || 1;
		const k = clamp((off + 0.7) * 1.2, 0, 1.5);
		return [(-gx / l) * k, (-gz / l) * k];
	}

	/** It turns towards where it wants to go and only ever goes the way it looks. */
	private move(wx: number, wz: number, pace: number, wet: boolean, dt: number): void {
		const { body: b } = this;
		const want = Math.hypot(wx, wz);
		if (want > 0.02) {
			const to = Math.atan2(wx, -wz);
			const swing = to - b.heading;
			const turn = swing - Math.round(swing / (Math.PI * 2)) * Math.PI * 2;
			b.heading +=
				clamp(turn, -(wet ? 1.1 : 1.9) * dt, (wet ? 1.1 : 1.9) * dt) *
				smooth(0.02, 0.12, want + 0.03);
			const ahead = Math.max(Math.cos(turn), 0);
			const now = Math.hypot(b.vx, b.vz);
			const goal = Math.min(want, pace * 1.5) * ahead ** 1.5;
			const v = now + clamp(goal - now, -1.4 * dt, 0.8 * dt);
			b.vx = Math.sin(b.heading) * v;
			b.vz = -Math.cos(b.heading) * v;
		} else {
			const k = Math.exp(-dt * (wet ? 0.8 : 6));
			b.vx *= k;
			b.vz *= k;
		}
		b.x += b.vx * dt;
		b.z += b.vz * dt;
		b.gone += Math.hypot(b.vx, b.vz) * dt;
	}
}

const FINE = 2;
/** Metres a second a bird gives way at most, and how far from its places it may come. */
const [YIELDS, ROAMS] = [0.8, 6] as const;

/** All the places of a flock with room to spare. */
function boxOf({ stops }: FlockPlan): readonly [number, number, number, number] {
	const far = Math.max(...stops.map((s) => s.wide)) + ROAMS;
	const [x, z] = [stops.map((s) => s.at[0]), stops.map((s) => s.at[1])];
	return [Math.min(...x) - far, Math.min(...z) - far, Math.max(...x) + far, Math.max(...z) + far];
}

/** Wishes to keep apart can lose against other wishes; two bodies in one place cannot be. */
function apart(birds: readonly Walker[], dt: number): void {
	for (let i = 1; i < birds.length; i++)
		for (let k = 0; k < i; k++) {
			const a = birds[i]!;
			const b = birds[k]!;
			if (a.body.up > 0 || b.body.up > 0) continue;
			const dx = a.body.x - b.body.x;
			const dz = a.body.z - b.body.z;
			const least = ((a.member.room + b.member.room) / 2) * BODY;
			if (dx * dx + dz * dz >= least * least) continue;
			const d = Math.hypot(dx, dz) || 0.01;
			const over = least - d;
			const go = Math.min(over / 2, 0.9 * dt) / d;
			a.body.x += dx * go;
			a.body.z += dz * go;
			b.body.x -= dx * go;
			b.body.z -= dz * go;
		}
}

/** Seconds the flock lives before its loop begins, and in which the loop's end finds its start. */
const BEFORE = 90;
const HOME = 25;

export function trace(plan: FlockPlan, ground: Ground): Track[] {
	const lead = plan.members[0]!;
	const wet = ground.toBank(...plan.stops[0]!.at) < 0;
	const legs = timetable(plan.stops, wet || plan.only === 'water' ? lead.swim : lead.walk);
	const birds = plan.members.map((m, i) => new Walker(m, i, plan, plan.stops[0]!.at));
	const tables = birds.map(() => new Float32Array(SAMPLES * PER_SAMPLE));
	const dt = STEP / FINE;
	const { company } = ground;
	const box = boxOf(plan);
	const near = company?.near(plan.name, box) ?? ALONE;
	birds.forEach((b, i) => {
		const start = legAt(legs, wrap(plan.shift - BEFORE));
		b.body.x = start.a[0] + Math.cos(i * 2.4) * 0.6 * Math.sqrt(i);
		b.body.z = start.a[1] + Math.sin(i * 2.4) * 0.6 * Math.sqrt(i);
	});
	for (let n = -BEFORE / dt; n < LOOP / dt; n++) {
		const time = n * dt;
		if (n >= 0 && n % FINE === 0)
			birds.forEach(({ body: b }, i) => {
				tables[i]!.set([b.x, b.z, b.up, b.heading, b.gone, 0], (n / FINE) * PER_SAMPLE);
			});
		const t = wrap(time + plan.shift);
		for (const b of birds) b.step(legs, t, birds, ground, near, dt, n >= 0);
		apart(birds, dt);
		for (const { body, member } of birds)
			if (body.up <= 0) company?.part(near, body, member, wrap(time + dt), YIELDS * dt);
	}
	birds.forEach((b, i) => bend(b.body, tables[i]!));
	const spot = { x: 0, z: 0 };
	for (let i = Math.floor((LOOP - HOME) / STEP); i < SAMPLES; i++) {
		untangle(birds, tables, i);
		const k = i * PER_SAMPLE;
		tables.forEach((at, n) => {
			if (!company || at[k + 2]! > 0) return;
			[spot.x, spot.z] = [at[k]!, at[k + 1]!];
			company.part(near, spot, birds[n]!.member, i * STEP, 1);
			[at[k], at[k + 1]] = [spot.x, spot.z];
		});
	}
	const tracks = birds.map((b, i) => close(b, tables[i]!, ground, plan));
	company?.note(plan.name, box, plan.members, tracks);
	return tracks;
}

/** Bends the last seconds so that the loop ends where it began. */
function bend(body: Body, at: Float32Array): void {
	const [ex, ez] = [at[0]! - body.x, at[1]! - body.z];
	const turned = at[3]! - body.heading;
	const eh = turned - Math.round(turned / (Math.PI * 2)) * Math.PI * 2;
	const base = at[4]!;
	let gone = 0;
	for (let i = 0; i < SAMPLES; i++) {
		const k = i * PER_SAMPLE;
		const f = smooth(LOOP - HOME, LOOP, i * STEP);
		at[k]! += ex * f;
		at[k + 1]! += ez * f;
		at[k + 3]! += eh * f;
		if (i) gone += Math.max(at[k + 4]! - base - gone, 0);
		at[k + 4] = gone;
	}
}

/** On their bent ways home two may cross; whoever would be inside another goes round it. */
function untangle(birds: readonly Walker[], tables: Float32Array[], sample: number): void {
	const n = sample * PER_SAMPLE;
	for (let again = 0; again < 4; again++)
		for (let i = 1; i < birds.length; i++)
			for (let k = 0; k < i; k++) {
				const [a, b] = [tables[i]!, tables[k]!];
				if (a[n + 2]! > 0 || b[n + 2]! > 0) continue;
				const [dx, dz] = [a[n]! - b[n]!, a[n + 1]! - b[n + 1]!];
				const d = Math.hypot(dx, dz) || 0.01;
				const over = ((birds[i]!.member.room + birds[k]!.member.room) / 2) * BODY - d;
				if (over <= 0) continue;
				a[n]! += (dx / d) * over * 0.5;
				a[n + 1]! += (dz / d) * over * 0.5;
				b[n]! -= (dx / d) * over * 0.5;
				b[n + 1]! -= (dz / d) * over * 0.5;
			}
}

function close(
	{ acts, member: { wade } }: Walker,
	at: Float32Array,
	ground: Ground,
	plan: FlockPlan
): Track {
	const last = (SAMPLES - 1) * PER_SAMPLE;
	const round = at[last + 4]! + Math.hypot(at[0]! - at[last]!, at[1]! - at[last + 1]!);
	for (let i = 0; i < SAMPLES; i++) rest(at, i * PER_SAMPLE, ground, wade);
	const list = acts.map((a) => ({ act: a.act, from: wrap(a.from - plan.shift) }));
	list.sort((a, b) => a.from - b.from);
	// Whatever it was doing when the loop ended goes on over the seam.
	if (!list.length || list[0]!.from > 0)
		list.unshift({ act: list[list.length - 1]?.act ?? 'go', from: 0 });
	return {
		at,
		round,
		from: Float32Array.from(list, (a) => a.from),
		doing: Uint8Array.from(list, (a) => actNumber(a.act))
	};
}

/** On what it stands: the ground, the bed while it can wade, or the water. */
function rest(at: Float32Array, k: number, { toBank, height, level }: Ground, wade: number): void {
	const [x, z] = [at[k]!, at[k + 1]!];
	const off = toBank(x, z);
	const bed = height(x, z);
	const swims = off < 0 && level - bed > wade;
	const up = at[k + 2]!;
	at[k + 2] = up + (swims || up > 0.3 ? level : bed);
	at[k + 5] = swims && up < 0.12 ? 1 : 0;
}
