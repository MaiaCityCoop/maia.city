// How everyone but the trams drives: keep the gap to whoever is in front, slow for curves, stop at
// a red light or a line, and enter a junction only when its ground is free and there is room behind.
import { BIKE, CAR } from '../network/lanes';
import type { Plan } from '../network/plan';
import { EASE } from '../network/paths';
import { GREEN, RED, YELLOW } from '../network/signals';
import type { Bars } from './bars';
import { chance, CYCLING, type Kind, MANNER, SIZE } from './kinds';
import { SIGHT, Sight } from './sight';
import { type State, VEHICLES } from './state';

/** Seconds of one step. */
export const STEP = 0.2;
/** Metres kept behind a standing car. */
const REST = 1.8;
/** Metres a standing vehicle needs besides its own length. */
const SPACE = 2;
const HARD = 7;
/** Seconds a side street waits politely before it takes any gap there is. */
const PATIENCE = 18;
/** Seconds in front of a full street until a driver takes another. */
const TIRED = 30;

export class Cars extends Sight {
	readonly use = new Uint8Array(VEHICLES);
	private readonly bus = new Uint8Array(VEHICLES);
	private readonly pull = new Float32Array(VEHICLES);
	private readonly brake = new Float32Array(VEHICLES);
	private readonly gap = new Float32Array(VEHICLES);
	private readonly pace = new Float32Array(VEHICLES);
	private readonly top = new Float32Array(VEHICLES);
	/** Priority of each link: the bigger street first, then straight on, right, left. */
	private readonly weight: Float32Array;
	/** How often somebody crossed a line without leave; the gate holds this at none. */
	ran = 0;

	constructor(plan: Plan, now: State, bars: Bars, kinds: Kind[]) {
		super(plan, now, bars);
		kinds.forEach((kind, i) => {
			const m = MANNER[kind];
			const own = chance(i, 5);
			this.length[i] = SIZE[kind].length;
			this.use[i] = kind === 'bike' || kind === 'cargo' ? BIKE : CAR;
			this.bus[i] = kind === 'bus' ? 1 : 0;
			this.pull[i] = m.pull * (0.85 + 0.3 * own);
			this.brake[i] = m.brake;
			this.gap[i] = m.gap * (0.85 + 0.4 * chance(i, 6));
			this.pace[i] = m.pace * (0.9 + 0.1 * own);
			this.top[i] = this.use[i] === BIKE ? CYCLING * m.pace * (0.8 + 0.5 * own) : 60;
		});
		this.weight = Float32Array.from(plan.net.links, (l) => {
			const way = Math.abs(l.bend) < 0.6 ? 2 : l.bend > 0 ? 1 : 0;
			return l.rank * 4 + way;
		});
	}

	/** Chooses the link at the end of a lane; main roads draw more traffic than side streets. */
	choose(i: number, lane: number): number {
		const { leaving, net, lanes } = this.plan;
		const [from, to] = [leaving.from[lane]!, leaving.from[lane + 1]!];
		const weigh = (id: number) => {
			const l = net.links[id]!;
			if (!(l.use & this.use[i]!)) return 0;
			const busy = this.plan.draw[l.b]!;
			const big = this.bus[i] ? (this.plan.busRoom[id] ? 1 : 0.0001) : busy;
			// Nobody turns into a street that is full if there is another way.
			return big * (Math.abs(l.bend) < 0.6 ? 2.4 : 1) * (this.room(i, l.b) ? 1 : 0.15);
		};
		let sum = 0;
		for (let k = from; k < to; k++) sum += weigh(leaving.items[k]!);
		let pick = chance(i, this.now.turns[i]!, 3) * sum;
		for (let k = from; k < to; k++) {
			const w = weigh(leaving.items[k]!);
			if (w > 0 && (pick -= w) <= 0) return leaving.items[k]! + lanes;
		}
		return -1;
	}

	/** Puts a vehicle at the end of a path's queue. */
	enter(i: number, path: number, s: number): void {
		const { now, plan } = this;
		now.path[i] = path;
		now.s[i] = s;
		now.ahead[i] = now.last[path]!;
		now.last[path] = i;
		if (now.ahead[i] === -1) now.first[path] = i;
		if (path >= plan.lanes) return;
		now.next[i] = this.choose(i, path);
		now.turns[i]!++;
		now.granted[i] = 0;
		now.wait[i] = 0;
	}

	/** Puts a vehicle on the road that was not there before. */
	appear(i: number, lane: number, s: number): void {
		this.now.stored[lane]! += this.length[i]! + SPACE;
		this.enter(i, lane, s);
	}

	/** Takes the first vehicle of a path out of it. */
	private leave(i: number): void {
		const { now } = this;
		const path = now.path[i]!;
		now.foe[i] = now.gone[path]!;
		now.gone[path] = i;
		// The one behind leads now. The queue is short, so walking it is cheap.
		let behind = -1;
		for (let k = now.last[path]!; k !== i && k !== -1; k = now.ahead[k]!) behind = k;
		if (behind === -1) {
			now.last[path] = -1;
			now.first[path] = -1;
		} else {
			now.ahead[behind] = -1;
			now.first[path] = behind;
		}
	}

	/** Whether the junction's ground is free, its light green and the way out open. */
	private may(i: number, link: number, colour: number): boolean {
		const { now, plan } = this;
		// Who waited in the middle for a gap turns as soon as the others get their yellow.
		const id = link - plan.lanes;
		const l = plan.net.links[id]!;
		const before = now.clock[0]! * STEP - 1.2;
		const early = colour === YELLOW && plan.signals.ofLane(l.a, before) === GREEN;
		const late = early && now.wait[i]! > 2 && now.v[i]! < 1;
		if (colour !== GREEN && !late) return false;
		if (!this.room(i, l.b) || this.bars.head[link] !== -1) return false;
		const { conflicts } = plan;
		const [from, to] = [conflicts.from[id]!, conflicts.from[id + 1]!];
		for (let k = from; k < to; k++) if (now.busy[conflicts.items[k]! + plan.lanes]!) return false;
		const mine = this.claim(i, id);
		for (let k = from; k < to; k++)
			if (this.yields(mine, l.b, conflicts.items[k]!, late)) return false;
		return true;
	}

	/** Whether a lane has space for one more even if all of it stands, so junctions stay clear. */
	private room(i: number, lane: number): boolean {
		const need = this.now.stored[lane]!;
		return need < 0.5 || need + this.length[i]! + SPACE <= this.plan.stop[lane]! + 1;
	}

	/** The right to go first: that of the link, and more for whoever has waited for long. */
	private claim(i: number, id: number): number {
		const wait = this.now.wait[i]!;
		return this.weight[id]! + (wait > PATIENCE ? 50 + wait : 0);
	}

	/** Whether somebody with more right is about to use a link in the way. */
	private yields(mine: number, into: number, other: number, late: boolean): boolean {
		const { now, plan } = this;
		const l = plan.net.links[other]!;
		const f = now.first[l.a]!;
		if (f === -1 || now.next[f] !== other + plan.lanes) return false;
		if (this.claim(f, other) <= mine) return false;
		if (late || plan.signals.ofLane(l.a, now.clock[0]! * STEP) !== GREEN) return false;
		const left = plan.stop[l.a]! - now.s[f]!;
		// Somebody without room to go, or behind a tram, waits for something else; but the next
		// free place in the street we both want is theirs.
		if (now.wait[f]! > 3 && this.bars.head[other + plan.lanes] !== -1) return false;
		if (now.wait[f]! > 3 && l.b !== into && !this.room(f, l.b)) return false;
		return left < Math.max(now.v[f]!, 3) * 3.2;
	}

	/** Stops at the line, or takes the junction when it is free. */
	private line(i: number): void {
		const { now, plan } = this;
		const lane = now.path[i]!;
		const link = now.next[i]!;
		const v = now.v[i]!;
		const left = plan.stop[lane]! - now.s[i]!;
		if (left < 0) return;
		const portal = link !== -1 && plan.net.links[link - plan.lanes]!.junction < 0;
		const colour = plan.signals.ofLane(lane, now.clock[0]! * STEP);
		const front = now.ahead[i]!;
		const mine = front === -1 || (now.granted[front] !== 0 && now.next[front] !== -1);
		if (now.granted[i]) {
			if (portal || colour === GREEN || now.granted[i] === 2 || (v * v) / 6 > left) return;
			this.release(i, link);
		}
		const need = (v * v) / (2 * EASE) + v * 0.4 + 3;
		if (left > need + 4) return;
		if (link !== -1 && mine && (portal ? this.free(i, link) : this.may(i, link, colour))) {
			this.grant(i, link, colour === GREEN ? 1 : 2);
			return;
		}
		// Red does not count, but whoever waited before it is still next.
		if (colour !== RED && v < 0.5) now.wait[i]! += STEP;
		if (now.wait[i]! > TIRED && link !== -1 && !this.room(i, plan.net.links[link - plan.lanes]!.b))
			this.turnElsewhere(i, lane);
		this.see(left + REST - 0.5, 0);
	}

	/** After a long wait for a full street, a driver looks for another way. */
	private turnElsewhere(i: number, lane: number): void {
		this.now.next[i] = this.choose(i, lane);
		this.now.turns[i]!++;
		this.now.wait[i] = PATIENCE;
	}

	private free(i: number, link: number): boolean {
		const { now, plan } = this;
		const b = plan.net.links[link - plan.lanes]!.b;
		const tail = now.last[b]!;
		for (let k = this.bars.head[b]!; k !== -1; k = this.bars.next[k]!)
			if (this.bars.at[k]! < this.length[i]! + 25) return false;
		return this.room(i, b) && (tail === -1 || this.back(tail) > 3);
	}

	private grant(i: number, link: number, how: number): void {
		const { now, plan } = this;
		now.granted[i] = how;
		now.busy[link]!++;
		now.stored[plan.net.links[link - plan.lanes]!.b]! += this.length[i]! + SPACE;
	}

	private release(i: number, link: number): void {
		const { now, plan } = this;
		now.granted[i] = 0;
		now.busy[link]!--;
		now.stored[plan.net.links[link - plan.lanes]!.b]! -= this.length[i]! + SPACE;
	}

	/** A bus waits at its stop while people get on. */
	private stopHere(i: number): void {
		const { now, plan } = this;
		if (!this.bus[i]) return;
		const lane = now.path[i]!;
		if (now.halt[i]! > 0) {
			now.halt[i]! -= STEP;
			this.see(REST - 1, 0);
			return;
		}
		const at = plan.busStop[lane]!;
		if (at < 0 || now.served[i] === lane) return;
		const left = at - now.s[i]!;
		if (left < -1) return;
		this.see(left + REST - 0.4, 0);
		if (left < 1.2 && now.v[i]! < 0.4) {
			now.halt[i] = 12 + 10 * chance(i, now.turns[i]!, 9);
			now.served[i] = lane;
		}
	}

	/** The speed the road allows here, with the next curve in mind. */
	private wish(i: number): number {
		const { now, plan } = this;
		const path = now.path[i]!;
		const s = now.s[i]!;
		let v = plan.paths.speedAt(path, s + now.v[i]! * 0.3);
		const left = plan.paths.length[path]! - s;
		const then = path < plan.lanes ? now.next[i]! : plan.net.links[path - plan.lanes]!.b;
		if (then !== -1 && left < 60) {
			let cap = plan.paths.speedAt(then, 0);
			// A short lane may end at a red light: come in slowly enough to stop on it.
			if (path >= plan.lanes) cap = Math.min(cap, Math.sqrt(4 * Math.max(plan.stop[then]! - 1, 1)));
			v = Math.min(v, Math.sqrt(cap * cap + 2 * EASE * left));
		}
		return Math.min(v * this.pace[i]!, this.top[i]!);
	}

	/** Decides how one vehicle speeds up or brakes during the coming step. */
	decide(i: number): void {
		const { now, plan } = this;
		const path = now.path[i]!;
		if (path === -1) return;
		this.lead = SIGHT;
		this.leadV = 60;
		this.look(i);
		this.keepClear(i);
		if (path < plan.lanes) {
			this.stopHere(i);
			this.line(i);
		}
		this.rails(i);
		const v = now.v[i]!;
		const want = Math.max(this.wish(i), 1);
		const pull = this.pull[i]!;
		const gap = Math.max(this.lead, 0.05);
		const near =
			REST +
			Math.max(
				0,
				v * this.gap[i]! + (v * (v - this.leadV)) / (2 * Math.sqrt(pull * this.brake[i]!))
			);
		let a = pull * (1 - (v / want) ** 4 - (near / gap) ** 2);
		if (this.lead <= REST && v < 0.3 && this.leadV < 0.3) a = -v / STEP;
		now.a[i] = Math.min(Math.max(a, -HARD, -v / STEP), pull);
	}

	/** Moves one vehicle on by a step and hands it over to its next path. */
	move(i: number): void {
		const { now, plan } = this;
		if (now.path[i] === -1) return;
		const v = now.v[i]!;
		const way = Math.max(v * STEP + 0.5 * now.a[i]! * STEP * STEP, 0);
		now.s[i]! += way;
		now.run[i]! += way;
		now.v[i] = Math.max(v + now.a[i]! * STEP, 0);
		const path = now.path[i]!;
		const over = now.s[i]! - plan.paths.length[path]!;
		if (over >= 0) this.pass(i, path, over);
		this.clear(i);
	}

	private pass(i: number, path: number, over: number): void {
		const { now, plan } = this;
		this.leave(i);
		now.past2[i] = now.past[i]!;
		now.past[i] = path;
		if (path < plan.lanes) {
			const link = now.next[i]!;
			if (!now.granted[i]) {
				this.ran++;
				this.grant(i, link, 1);
			}
			now.stored[path]! -= this.length[i]! + SPACE;
			now.older[i] = now.held[i]!;
			now.held[i] = link;
			this.enter(i, link, over);
			return;
		}
		this.enter(i, plan.net.links[path - plan.lanes]!.b, over);
	}

	/** Takes a vehicle off the road where the drawn world ends; anywhere else it drives on. */
	retire(i: number): void {
		const { now, plan } = this;
		const path = now.path[i]!;
		if (path < plan.lanes || plan.net.links[path - plan.lanes]!.junction !== -2) return;
		now.stored[plan.net.links[path - plan.lanes]!.b]! -= this.length[i]! + SPACE;
		for (const id of [now.held[i]!, now.older[i]!]) if (id !== -1) now.busy[id]!--;
		now.held[i] = now.older[i] = now.past[i] = now.past2[i] = -1;
		this.leave(i);
		now.path[i] = -1;
	}

	/** Gives a junction free once the tail has left it. */
	private clear(i: number): void {
		const { now, plan } = this;
		const path = now.path[i]!;
		if (path >= plan.lanes) {
			if (now.older[i] !== -1 && this.back(i) + plan.paths.length[now.past[i]!]! >= 0) {
				now.busy[now.older[i]!]!--;
				now.older[i] = -1;
			}
			return;
		}
		if (now.held[i] !== -1 && this.back(i) >= 1.6) {
			now.busy[now.held[i]!]!--;
			now.held[i] = -1;
			if (now.older[i] !== -1) {
				now.busy[now.older[i]!]!--;
				now.older[i] = -1;
			}
		}
	}
}
