// The buses: each belongs to a line, follows its way over the streets, stops at each of its stops,
// obeys the lights, and goes round to the way back at the end. Where cars drive it queues with them.
import { BUS_BRAKES, type Yield } from '../../folk/yield';
import type { BusLine } from '../../network/buses';
import { type Contact, pathAt, trackAt } from '../../network/contacts';
import { Ahead } from '../../network/lines/ahead';
import type { Spot } from '../../network/paths';
import type { Plan } from '../../network/plan';
import { GREEN, RED } from '../../network/signals';
import { type Bars, SHUT } from '../bars';
import { chance } from '../kinds';
import { clearing } from '../sight';
import { BUSES, CARS, type State, TRAMS } from '../state';
import { type Box, boxesOf, nextBox } from './boxes';
import { Depot } from './depot';
import { MARK } from './ground';
import { AROUND, BESIDE, FIRM, firmOf, LENGTH, MEET, MEET_RAILS, RAILS, Room } from './room';
import { OPEN } from './times';

/** Seconds of one step, as for everybody else. */
const STEP = 0.2;
const PULL = 1;
const BRAKE = 1.2;
const REST = 2;
const SIGHT = 80;
/** Seconds at a stop. */
const DWELL = 11;
/** Seconds of standing after which somebody who waits has more right, and after which two that
 * stand nose to nose pass each other all the same. */
const PATIENCE = 14;
const STUCK = 25;
const PAST = 9;
/** Who drives slower than this belongs to a queue. */
const SLOW = 1.5;
/** Metres from which on a lane met head on is a narrow street, not a crossing. */
const NARROW = 14;
/** Metres after a bus has come into a lane in which its tail is still coming over. */
const OVER = 4;
/** Metres before somebody else's way at which a bus waits for it. */
const BEFORE = 1.6;
/** Metres after its beginning from which on somebody comes into a lane from the side. */
const SIDE = 3;

const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

export class Buses {
	readonly room: Room;
	readonly depot: Depot;
	/** For each line, the lanes it meets. */
	private readonly met: Ahead[];
	/** The links that lead into each lane, and the lanes that begin where the drawn world ends. */
	private readonly into = new Map<number, number[]>();
	private readonly doors: Set<number>;
	/** Pairs that had to squeeze past; the gate reads it. */
	squeezed = 0;
	private readonly boxes: Box[][];
	folk!: Yield;
	private lead = 0;
	private leadV = 0;
	/** Metres to the end of the queue in front, if one stands there. */
	private queue = 0;
	/** Metres in front of each bus that others keep free. */
	private readonly sweep = new Float32Array(BUSES);

	constructor(
		private readonly plan: Plan,
		private readonly now: State,
		private readonly bars: Bars,
		private readonly carLength: Float32Array,
		tramLength: Float32Array
	) {
		this.room = new Room(plan, now, carLength, tramLength);
		this.met = plan.byBus.map((list) => new Ahead(list));
		for (const l of plan.net.links)
			this.into.set(l.b, [...(this.into.get(l.b) ?? []), l.id + plan.lanes]);
		this.boxes = boxesOf(plan);
		this.doors = new Set(plan.net.links.filter((l) => l.junction === -2).map((l) => l.b));
		this.depot = new Depot(plan, now, this.room);
	}

	/** Departures nobody was there for. */
	get missed(): number {
		return this.depot.missed;
	}

	/** The line a vehicle runs on, or none while it is off the road. */
	lineOf(i: number): BusLine | undefined {
		return this.plan.buses[this.now.path[i]! - this.plan.busBase];
	}

	private get clock(): number {
		return this.now.clock[0]! * STEP;
	}

	/** Every bus where the timetable has it at this moment of the hour. */
	place(hour: number): void {
		this.depot.place(hour);
	}

	/** Sends off whoever the timetable has now. */
	depart(hour: number): void {
		this.depot.depart(hour);
	}

	/** Lays everybody long on the ground and tells the cars where buses are and will be. */
	announce(): void {
		const { now, plan, bars, room } = this;
		room.lay(true);
		for (let t = 0; t < TRAMS; t++) {
			const route = now.tramRoute[t]!;
			if (route === -1 || (now.tramV[t]! < 0.5 && now.tramA[t]! <= 0) || now.tramHalt[t]! > 3)
				continue;
			const far = Math.max(12, now.tramV[t]! * 3.4 + 9);
			room.claim(BUSES + t, plan.rails + route, now.tramS[t]!, far, 1e6);
		}
		for (let k = 0; k < BUSES; k++) {
			const i = CARS + k;
			const line = now.path[i]! - plan.busBase;
			if (line < 0) continue;
			const [s, v] = [now.s[i]!, now.v[i]!];
			let far = v > 0.4 || now.a[i]! > 0 ? Math.max(9, (v * v) / 2.2 + v + 3) : 0;
			// Who has waited long for a gap among the cars asks them to leave one.
			if (now.wait[i]! > PATIENCE) far = Math.max(far, 7);
			if (now.halt[i]! > 2) far = 0;
			// Who stops before a junction because it is full behind it asks for no way across.
			if (!now.granted[i]) far = v < 0.4 ? 0 : Math.min(far, (v * v) / 2.4 + 1);
			for (const g of plan.busGates[line]!)
				if (g.at > s && g.at < s + far && this.colour(g) !== GREEN) far = g.at - s;
			if (far > 0) far = room.claim(k, plan.busBase + line, s, far, this.right(i), v);
			this.sweep[k] = far;
			this.shut(line, s, v, far, bars);
		}
	}

	/** Bars across the lanes that a bus is on or about to cross. */
	private shut(line: number, s: number, v: number, far: number, bars: Bars): void {
		const [tail, met] = [s - LENGTH, this.met[line]!];
		for (let k = met.from(tail - 1); k < met.list.length; k++) {
			const c = met.list[k]!;
			if (c.t0 > s + far) break;
			if (c.t1 < tail - 1) continue;
			// Whoever is clearing the tracks passes a bus that is still coming, but not one that is there.
			if (!c.same) bars.put(c.path, c.p0, s > c.t0 ? 0 : SHUT);
			else if (s < c.t0) {
				// It comes in from the side or the world's edge: whoever is not there yet lets it.
				if (c.p0 > SIDE || this.doors.has(c.path)) bars.put(c.path, c.p0, SHUT);
			} else {
				bars.put(c.path, Math.max(pathAt(c, Math.max(tail, c.t0)), 0), v);
				if (c.path < this.plan.lanes) bars.load[c.path]! += LENGTH + 2;
			}
		}
	}

	private colour(gate: { junction: number; turn: number }): number {
		return gate.turn < 0 ? GREEN : this.plan.signals.colour(gate.junction, gate.turn, this.clock);
	}

	/** Who has waited goes first; else always the same order, so that nobody waits for each other. */
	private right(i: number): number {
		const wait = this.now.wait[i]!;
		return 1 + CARS + BUSES - i + (wait > PATIENCE ? Math.round(wait) * 1000 : 0);
	}

	private see(gap: number, v: number): void {
		if (gap < this.lead) {
			this.lead = gap;
			this.leadV = v;
		}
	}

	/** Whether a lane comes the other way where two cannot pass, from its beginning on. */
	private headOn({ same, path, p0, t0, t1, ps }: Contact): boolean {
		// Only places further and further along the lane are kept, so against it there is one.
		return !same && path < this.plan.lanes && p0 < 3 && t1 - t0 > NARROW && ps.length < 3;
	}

	/** Cars, bicycles on the lanes in front, as a tram sees them. */
	private cars(s: number, c: Contact): void {
		const { now, plan } = this;
		const length = plan.paths.length[c.path]!;
		// Where two cannot pass, whoever is turning in already comes through first.
		if (this.headOn(c) && s < c.t0)
			for (const link of this.into.get(c.path) ?? [])
				if (now.last[link] !== -1) this.see(c.t0 - BEFORE - s, 0);
		for (let i = now.last[c.path]!; i !== -1; i = now.ahead[i]!)
			this.car(s, c, now.s[i]!, now.s[i]! - this.carLength[i]!, now.v[i]!);
		const gone = now.gone[c.path]!;
		if (gone === -1) return;
		const front = now.past[gone] === c.path ? length + now.s[gone]! : -1;
		if (front > 0 && now.path[gone] !== c.path)
			this.car(s, c, front, front - this.carLength[gone]!, now.v[gone]!);
	}

	private car(s: number, c: Contact, front: number, back: number, v: number): void {
		if (back > c.p1 - 0.3) return;
		if (front < c.p0 - 0.2) {
			// Whoever has to clear the tracks cannot stop for me: it comes through first.
			if (s < c.t0 && v > 0.5 && c.p0 - front < clearing(this.plan, c.path, front))
				this.see(c.t0 - BEFORE - s, 0);
			return;
		}
		if (!c.same || (back < c.p0 && s < c.t0)) {
			this.see(c.t0 - BEFORE - s, 0);
			return;
		}
		// Whoever stands before the bar behind my tail waits for me: not both for each other.
		if (s > c.t0 && front < pathAt(c, Math.max(s - LENGTH, c.t0)) + 0.35) return;
		const at = trackAt(c, Math.max(back, c.p0));
		if (at <= s - 1.5) {
			// Beside me while I come over from the kerb into its lane: it has to be past me first.
			if (s - c.t0 < LENGTH + OVER) this.see(0.3, v * 0.6);
			return;
		}
		this.see(at - s, v);
		if (v < SLOW) this.queue = Math.min(this.queue, at - s);
	}

	/** Other buses and trams, by the ground they stand on or have a right to. */
	private long(i: number, path: number, s: number, v: number, reach: number): void {
		const { plan, now } = this;
		const { ground } = this.room;
		const me = i - CARS;
		const mine = this.right(i);
		const far = Math.min(Math.max((v * v) / 2 + 14, reach), SIGHT);
		const firm = firmOf(v);
		const wide = now.wait[i]! < 0;
		for (let g = MARK / 2; g < far; g += MARK) {
			plan.paths.at(path, s + g, spot);
			const n = ground.around(me, spot.x, spot.z, AROUND);
			for (let k = 0; k < n; k++) {
				const m = ground.found[k]!;
				const who = ground.who[m]!;
				const [dx, dz] = [ground.x[m]! - spot.x, ground.z[m]! - spot.z];
				const ahead = dx * spot.dx + dz * spot.dz;
				const across = Math.abs(dx * spot.dz - dz * spot.dx);
				const rails = who >= BUSES;
				if (across > (rails ? RAILS : BESIDE) || Math.abs(ahead) > MARK) continue;
				const along = g + ahead;
				// Of two that touch already the first of the list goes on.
				if (along < 0.9 || (along < 1.6 && who > me && who < BUSES)) continue;
				const dot = ground.dx[m]! * spot.dx + ground.dz[m]! * spot.dz;
				if (dot < -0.9 && across > (rails ? MEET_RAILS : MEET)) continue;
				const right = ground.right[m]!;
				if (right === 0) {
					if (wide && dot < 0.3 && ground.v[m]! < 0.3) {
						this.squeezed++;
						continue;
					}
					this.see(along - 1.6, ground.v[m]! * Math.max(dot, 0));
					if (ground.v[m]! < SLOW) this.queue = Math.min(this.queue, along - 1.6);
					continue;
				}
				// Whoever cannot stop any more goes first; else the one with more right.
				const more = right % FIRM > mine;
				if (right >= FIRM ? more || g > firm : more && g > firm) this.see(along - 2.6, 0);
			}
			if (this.lead < g - MARK * 2) return;
		}
	}

	decide(i: number): void {
		const { now, plan } = this;
		const path = now.path[i]!;
		const line = plan.buses[path - plan.busBase];
		if (!line) return;
		const [s, v] = [now.s[i]!, now.v[i]!];
		this.lead = SIGHT;
		this.leadV = 40;
		this.queue = SIGHT;
		const met = this.met[path - plan.busBase]!;
		for (let k = met.from(s); k < met.list.length; k++) {
			const c = met.list[k]!;
			if (c.t0 > s + SIGHT) break;
			if (c.t1 >= s) this.cars(s, c);
		}
		const box = nextBox(this.boxes[path - plan.busBase]!, s);
		const room = box && box.from - s < (v * v) / 2.2 + 6 ? box.to - s + LENGTH + 2 : 0;
		this.long(i, path, s, v, room);
		const traffic = this.lead;
		// Not onto a junction before there is room for all of it on the other side.
		const start = box ? box.from - s : 0;
		const full =
			now.wait[i]! >= 0 &&
			this.queue < Math.min(room, SIGHT) &&
			this.queue > start - 1 &&
			start > (v * v) / 5 - 0.4;
		if (full) this.see(start + REST - 0.5, 0);
		now.granted[i] = full ? 0 : 1;
		let red = false;
		for (const g of plan.busGates[path - plan.busBase]!) {
			const left = g.at - s;
			if (left < 0) continue;
			if (left > SIGHT) break;
			const colour = this.colour(g);
			if (colour === RED || (colour !== GREEN && (v * v) / 2.6 < left)) {
				this.see(left + REST - 0.5, 0);
				red ||= left < 6;
			}
		}
		const halt = line.halts[now.served[i]!];
		if (halt) this.see(halt.at - s + REST, 0);
		if (now.halt[i]! > 0) this.see(0, 0);
		// Only whoever stands because of others grows impatient.
		const wait = now.wait[i]!;
		if (wait < 0) now.wait[i] = Math.min(wait + STEP, 0);
		else if (v > 0.4 || now.halt[i]! > 0 || red) now.wait[i] = 0;
		else if (traffic < 8 || full) {
			const more = wait + (full ? STEP / 4 : STEP);
			now.wait[i] = more > STUCK ? -PAST : more;
		}
		const want = Math.max(plan.paths.speedAt(path, s + v * 0.4), 1.5);
		this.people(i, path, want);
		const gap = Math.max(this.lead, 0.05);
		const near =
			REST + Math.max(0, v * 1.3 + (v * (v - this.leadV)) / (2 * Math.sqrt(PULL * BRAKE)));
		let a = PULL * (1 - (v / want) ** 4 - (near / gap) ** 2);
		if (this.lead <= REST + 0.1 && v < 0.3) a = -v / STEP;
		now.a[i] = Math.min(Math.max(a, -5, -v / STEP), PULL);
	}

	/** Waits for whoever crosses its way, and does not drive onto a crossing it cannot leave. */
	private people(i: number, path: number, want: number): void {
		const { folk, now } = this;
		folk.begin(this.clock, BUS_BRAKES, now.v[i]!, want, LENGTH, now.shy[i]!);
		folk.behind(this.lead, this.leadV).pass(path, -now.s[i]!);
		now.shy[i] = folk.shy(STEP);
		this.see(folk.stop + REST, folk.stopV);
	}

	move(i: number): void {
		const { now, plan } = this;
		const path = now.path[i]!;
		const line = plan.buses[path - plan.busBase];
		if (!line) return;
		const v = now.v[i]!;
		const way = Math.max(v * STEP + 0.5 * now.a[i]! * STEP * STEP, 0);
		now.s[i]! += way;
		now.run[i]! += way;
		now.v[i] = Math.max(v + now.a[i]! * STEP, 0);
		this.stop(i, path - plan.busBase, line);
		if (now.path[i] !== path) return;
		if (now.s[i]! < plan.paths.length[path]! - 0.05) return;
		if (line.next < 0) now.path[i] = -1;
		else {
			now.path[i] = plan.busBase + line.next;
			now.s[i] = line.onto + now.s[i]! - plan.paths.length[path]!;
			now.served[i] = 0;
		}
	}

	/** Opens the doors at a stop, and shuts them when it is time. */
	private stop(i: number, n: number, line: BusLine): void {
		const { now } = this;
		const k = now.served[i]!;
		const halt = line.halts[k];
		if (now.halt[i]! > 0) {
			// At the first stop it waits for its time: depart() lets it go. Whoever has another bus behind
			// it leaves a little early, and waits for the clock at a stop where it is in nobody's way;
			// with no trip soon it goes to its garage.
			if (k === 0 && line.inside[0]) {
				now.halt[i] = Math.max(now.halt[i]! - STEP, OPEN);
				if (now.halt[i] !== OPEN || !this.room.pressed(i)) return;
				if (!this.depot.early(n)) now.path[i] = -1;
				return;
			}
			const open = now.halt[i]! >= OPEN;
			now.halt[i]! -= STEP;
			// Whoever is early waits with open doors, and shuts them once, when it is time. Nobody waits
			// for the clock while others wait behind it.
			const early = halt ? now.turns[i]! * STEP + halt.after - this.clock : 0;
			const waits = open && now.halt[i]! < OPEN && early > OPEN;
			if (waits && !this.last(line, k) && !this.room.pressed(i)) now.halt[i] = OPEN;
			if (now.halt[i]! > 0) return;
			now.halt[i] = 0;
			now.served[i] = k + 1;
			if (!this.last(line, k)) return;
			if (line.next < 0 || this.depot.full(line.next)) now.path[i] = -1;
			else if (line.stays) this.turn(i, line, halt!.at);
			return;
		}
		if (!halt || now.v[i]! > 0.3 || halt.at - now.s[i]! > 1) return;
		now.halt[i] = DWELL * (0.8 + 0.6 * chance(n, k, now.turns[i]! & 255));
		if (k === 0 && line.inside[0]) this.depot.board(i);
	}

	/** Where the way back begins at the same post, the bus becomes the next one there. */
	private turn(i: number, line: BusLine, at: number): void {
		const { now, plan } = this;
		now.path[i] = plan.busBase + line.next;
		now.s[i] = plan.buses[line.next]!.halts[0]!.at + now.s[i]! - at;
		now.served[i] = 0;
		now.halt[i] = OPEN;
		this.depot.board(i);
	}

	private last(line: BusLine, k: number): boolean {
		return line.inside[1] && k === line.halts.length - 1;
	}
}
