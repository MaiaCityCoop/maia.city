// What a driver sees: whoever is in front, on this path or the next ones, trams on the rails, and
// crossings that must stay clear.
import type { Spot } from '../network/paths';
import type { Plan } from '../network/plan';
import { CAR_BRAKES, type Yield } from '../folk/yield';
import { type Bars, KEEP, SHUT } from './bars';
import { type State, VEHICLES } from './state';

/** How far a driver looks ahead. */
export const SIGHT = 70;
/** Seconds of one step, and metres kept behind whatever stands, as in cars.ts. */
const STEP = 0.2;
const REST = 1.8;

const spot = (): Spot => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 });
const [me, other] = [spot(), spot()];

/** Who has already entered a crossing drives on and clears it: metres in which bars do not count. */
export function clearing({ zones: { from, items } }: Plan, path: number, s: number): number {
	for (let k = from[path]!; k < from[path + 1]!; k += 2)
		if (s > items[k]! - 0.2 && s < items[k + 1]! + 1) return items[k + 1]! - s + 7;
	return -1;
}

export class Sight {
	readonly length = new Float32Array(VEHICLES);
	protected lead = 0;
	protected leadV = 0;
	/** People on foot; the world sets it. */
	folk!: Yield;

	constructor(
		protected plan: Plan,
		protected now: State,
		protected bars: Bars
	) {}

	/** Remembers the nearest thing in front: how far it is and how fast it goes. */
	protected see(gap: number, v: number): void {
		if (gap < this.lead) {
			this.lead = gap;
			this.leadV = v;
		}
	}

	protected back(i: number): number {
		return this.now.s[i]! - this.length[i]!;
	}

	/** How far somebody's tail is past the end of a path they left, or far away. */
	protected tailBehind(i: number, path: number): number {
		const { now, plan } = this;
		if (now.path[i] === path) return SIGHT;
		if (now.past[i] === path) return this.back(i);
		if (now.past2[i] === path) return this.back(i) + plan.paths.length[now.past[i]!]!;
		return SIGHT;
	}

	/** Looks along the way ahead for the first vehicle on it. */
	protected look(i: number): void {
		const { now, plan } = this;
		const s = now.s[i]!;
		const path = now.path[i]!;
		if (path >= plan.lanes) this.beside(i, path, s);
		const front = now.ahead[i]!;
		if (front !== -1) {
			this.see(this.back(front) - s, now.v[front]!);
			return;
		}
		let left = plan.paths.length[path]! - s;
		let link = path;
		if (path < plan.lanes) {
			link = now.next[i]!;
			// Somebody who has just turned off may still have their tail in this lane.
			const gone = now.gone[path]!;
			if (gone !== -1) {
				const tail = this.tailBehind(gone, path);
				if (link !== -1 && tail < plan.split[link - plan.lanes]!)
					this.see(left + tail, now.v[gone]!);
			}
			if (link === -1 || left > SIGHT) return;
			const on = now.last[link]!;
			if (on !== -1) {
				this.see(left + this.back(on), now.v[on]!);
				return;
			}
			left += plan.paths.length[link]!;
		}
		if (left > SIGHT) return;
		const b = plan.net.links[link - plan.lanes]!.b;
		const on = now.last[b]!;
		if (on !== -1) this.see(left + this.back(on), now.v[on]!);
	}

	/** After a fork the car on the other branch is in the way until the two have parted. */
	private beside(i: number, link: number, s: number): void {
		const { now, plan } = this;
		const lane = now.past[i]!;
		plan.paths.at(link, s, me);
		// Several may have left just before, some of them slow: ask each for the one before.
		let foe = now.foe[i]!;
		for (let k = 0; k < 4 && foe !== -1 && foe !== i; k++, foe = now.foe[foe]!) {
			if (this.tailBehind(foe, lane) >= plan.split[link - plan.lanes]!) return;
			if (now.path[foe] === link) continue;
			plan.paths.at(now.path[foe]!, Math.max(this.back(foe), 0), other);
			const ahead = (other.x - me.x) * me.dx + (other.z - me.z) * me.dz;
			if (ahead > -2.5) this.see(Math.max(ahead, 0), now.v[foe]!);
		}
	}

	/** A tram on or near the way counts as somebody in front. */
	protected rails(i: number): void {
		const { now, bars, plan } = this;
		const s = now.s[i]!;
		let path = now.path[i]!;
		let left = -s;
		const leaving = clearing(plan, path, s);
		for (let hop = 0; hop < 3 && left < SIGHT; hop++) {
			for (let k = bars.head[path]!; k !== -1; k = bars.next[k]!) {
				const gap = left + bars.at[k]!;
				const v = bars.v[k]!;
				if (gap < -0.3 || v === KEEP || (v === SHUT && gap < leaving)) continue;
				if (hop || bars.at[k]! > 0.5) this.see(gap - 0.6, Math.max(v, 0));
			}
			left += plan.paths.length[path]!;
			if (path >= plan.lanes) path = plan.net.links[path - plan.lanes]!.b;
			else if (hop === 0 && now.granted[i]) path = now.next[i]!;
			else return;
		}
	}

	/** Lets people cross in front: on this path, over the junction and on the street behind it. */
	protected people(i: number, want: number): void {
		const { folk, now, plan } = this;
		const { length } = this;
		folk.begin(now.clock[0]! * STEP, CAR_BRAKES, now.v[i]!, want, length[i]!, now.shy[i]!);
		folk.behind(this.lead, this.leadV);
		let path = now.path[i]!;
		let left = -now.s[i]!;
		const past = now.past[i]!;
		if (past !== -1 && -left < length[i]!) folk.tail(past, left - plan.paths.length[past]!);
		for (let hop = 0; hop < 3 && folk.pass(path, left); hop++) {
			left += plan.paths.length[path]!;
			if (path >= plan.lanes) path = plan.net.links[path - plan.lanes]!.b;
			else if (hop === 0 && now.granted[i]) path = now.next[i]!;
			else break;
		}
		now.shy[i] = folk.shy(STEP);
		this.see(folk.stop + REST, 0);
	}

	/** Nobody drives onto the tracks unless there is room to leave them again. */
	protected keepClear(i: number): void {
		const { now, plan } = this;
		const s = now.s[i]!;
		let path = now.path[i]!;
		let left = -s;
		const { from, items } = plan.zones;
		const gap = this.lead;
		// Only a leader at full speed will surely be gone.
		const soon = this.leadV > 6 ? this.leadV : 0;
		for (let hop = 0; hop < 2 && left < gap; hop++) {
			for (let k = from[path]!; k < from[path + 1]!; k += 2) {
				const start = left + items[k]!;
				if (start < -0.3 || start > gap) continue;
				if (gap + soon - left - items[k + 1]! < this.length[i]! + 2) this.see(start - 0.6, 0);
			}
			left += plan.paths.length[path]!;
			if (path >= plan.lanes) path = plan.net.links[path - plan.lanes]!.b;
			else if (now.granted[i]) path = now.next[i]!;
			else return;
		}
	}
}
