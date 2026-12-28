// Which trams stand still although neither a stop, nor a red light, nor somebody who waits for one
// of these holds them; and who on foot is under a tram that drives.
import { People } from '../../engine/people/table';
import { crowdAt } from '../../engine/people/crowd';
import { Waiters } from '../../engine/people/plan/behind';
import { GREEN } from '../../engine/traffic/network/signals';
import { TRAM } from '../../engine/traffic/sim/kinds';
import type { Knots } from '../../engine/traffic/sim/knots';
import { newPose, tramPose } from '../../engine/traffic/sim/pose';
import { TRAMS } from '../../engine/traffic/sim/state';
import type { World } from '../../engine/traffic/sim/world';
import { once } from '../standing/town';
import { height, town } from './town';

/** Slower than this nobody would say that it drives. */
const STANDS = 0.2;
/** Metres behind another one in which a tram stands because that one does. */
const NEXT = 6;
/** Metres a car needs in a queue: a street with less than that left is full. */
const CAR = 6.5;

type Gaps = Pick<Knots, 'gap' | 'holds' | 'free'>;

export class Held {
	/** Seconds each tram has stood by now, and the longest anybody stood, with the place. */
	readonly stood = new Float32Array(TRAMS);
	longest = 0;
	where = '';
	/** Trams on the road and trams held, summed over the looks. */
	many = 0;
	held = 0;
	private looks = 0;
	private readonly spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

	constructor(private readonly world: World) {}

	/** Whether a tram stands at its stop, at a red light, or next behind one that does. */
	private excused(t: number, hops = 0): boolean {
		const { now, plan, trams } = this.world;
		const [run, s] = [plan.runs[now.tramRun[t]!]!, now.tramS[t]!];
		if (now.tramHalt[t]! > 0 || (run.begins && !now.tramStop[t])) return true;
		const red = plan.gates[now.tramRoute[t]!]!.some(
			({ at, junction, turn }) =>
				turn >= 0 &&
				at > s - 0.5 &&
				at < s + 4 &&
				plan.signals.colour(junction, turn, now.clock[0]! * 0.2) !== GREEN
		);
		if (red || this.queues(t)) return true;
		const { knots } = trams as unknown as { knots: Gaps };
		for (let j = 0; j < TRAMS && hops < 6; j++)
			if (j !== t && now.tramRoute[j] !== -1 && now.tramV[j]! < STANDS)
				if (knots.gap(t, j) < NEXT || this.shuts(knots, t, j))
					if (this.excused(j, hops + 1)) return true;
		return false;
	}

	/** Whether it stands in a street it shares with cars, behind those who wait there at a red light
	 * or cannot turn into the next street, because that is full up to a red light of its own. */
	private queues(t: number): boolean {
		const { now, plan } = this.world;
		const s = now.tramS[t]!;
		return plan.byRoute[now.tramRoute[t]!]!.some(({ same, path, t0, t1 }) => {
			if (!same || path >= plan.lanes || t0 > s || t1 < s) return false;
			const first = now.first[path]!;
			if (first === -1 || now.v[first]! > STANDS) return false;
			if (this.red(path)) return true;
			const link = plan.net.links[now.next[first]! - plan.lanes];
			return !!link && now.stored[link.b]! > plan.stop[link.b]! - CAR && this.red(link.b);
		});
	}

	/** Whether the first of a lane stands and its light is not green. */
	private red(lane: number): boolean {
		const { now, plan } = this.world;
		const first = now.first[lane]!;
		if (first === -1 || now.v[first]! > STANDS || plan.signals.turnOf[lane]! < 0) return false;
		return plan.signals.ofLane(lane, now.clock[0]! * 0.2) !== GREEN;
	}

	/** Whether tram j is why tram t stands before a knot of points and crossings: nobody enters one
	 * before there is room for the whole of them behind it. */
	private shuts(knots: Gaps, t: number, j: number): boolean {
		const { now, plan, trams } = this.world;
		const [s, tail] = [now.tramS[t]!, now.tramS[j]! - trams.length[j]!];
		const [r, q] = [now.tramRoute[t]!, now.tramRoute[j]!];
		const { at, last } = knots.holds[r]!;
		const k = now.tramGrant[t]! + 1;
		if (k >= at.length || at[k]! - s > NEXT) return false;
		const its = plan.tramRails.knots[q]!.slice(0, now.tramGrant[j]! + 1);
		return plan.tramRails.knots[r]!.slice(k, last[k]! + 1).some((knot) => {
			if (knots.free(t, knot)) return false;
			if (knots.gap(t, j) + s < knot.to + trams.length[t]! + NEXT) return true;
			return its.some(({ id, to }) => id === knot.id && to > tail);
		});
	}

	/** One look at all of them, so many seconds after the last one. */
	look(seconds: number): void {
		const { now, plan } = this.world;
		this.looks++;
		for (let t = 0; t < TRAMS; t++) {
			const on = now.tramRun[t] !== -1;
			if (on) this.many++;
			const held = on && now.tramV[t]! < STANDS && !this.excused(t);
			this.stood[t] = held ? this.stood[t]! + seconds : 0;
			if (!held) continue;
			this.held++;
			if (this.stood[t]! <= this.longest) continue;
			this.longest = this.stood[t]!;
			plan.paths.at(plan.rails + now.tramRoute[t]!, now.tramS[t]!, this.spot);
			this.where = `${this.spot.x.toFixed(0)},${this.spot.z.toFixed(0)}`;
		}
	}

	/** How many trams are on the road at a time, and how many of them are held. */
	get mean(): { many: number; held: number } {
		return { many: this.many / this.looks, held: this.held / this.looks };
	}
}

const table = once(() => new People(town().people, town().ways, height));
const drawn = once(() => new Waiters(table(), town()));
const pose = newPose();
const at = { x: 0, y: 0, z: 0, heading: 0 };

/** The people who are drawn in the body of a tram that drives, by their number in the table. */
export function under(world: World, time: number, hour: number): number[] {
	const { now, trams } = world;
	const people = table();
	drawn().update({ dt: 1 });
	const cells = new Map<number, number[]>();
	const key = (x: number, z: number) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
	const bodies: { x: number; z: number; fx: number; fz: number }[] = [];
	for (let t = 0; t < TRAMS; t++) {
		if (now.tramRoute[t] === -1 || now.tramV[t]! < 0.5) continue;
		for (let k = 0; k < trams.sections[t]!; k++) {
			if (now.tramS[t]! < k * TRAM.section) continue;
			const { x, z, fx, fz } = tramPose(world, t, k, TRAM.section, pose);
			for (const dx of [-8, 0, 8])
				for (const dz of [-8, 0, 8]) {
					const own = key(x + dx, z + dz);
					cells.set(own, [...(cells.get(own) ?? []), bodies.length]);
				}
			bodies.push({ x, z, fx, fz });
		}
	}
	const share = crowdAt({ hour, season: 'summer', rain: 0, snowfall: 0 });
	const out: number[] = [];
	for (let i = 0; i < people.list.length; i++) {
		if (!people.walks(i) || people.rank(i) >= share[people.scene[i]!]!) continue;
		const { x, z } = people.whereIs(i, time, at);
		const hit = cells.get(key(x, z))?.some((b) => {
			const { x: bx, z: bz, fx, fz } = bodies[b]!;
			const [along, beside] = [(x - bx) * fx + (z - bz) * fz, (x - bx) * fz - (z - bz) * fx];
			return Math.abs(along) < TRAM.section / 2 && Math.abs(beside) < TRAM.width / 2;
		});
		if (hit) out.push(i);
	}
	return out;
}
