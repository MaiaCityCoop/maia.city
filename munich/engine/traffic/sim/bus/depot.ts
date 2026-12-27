// Which bus drives which trip: it sends buses out when the timetable has them, lets the one that
// waits at a first stop take whatever trip of its line leaves there next, and calls the others in.
import type { BusLine } from '../../network/buses';
import { pointAt } from '../../network/line';
import type { Plan } from '../../network/plan';
import { BUSES, CARS, type State } from '../state';
import type { Room } from './room';
import { due, OPEN, placeAfter, type Times, timesOf } from './times';

/** Seconds of one step, as for everybody else. */
const STEP = 0.2;
/** Metres by which two ways may differ where a bus changes from one to the other as it stands. */
const ALIKE = 0.45;
/** Seconds before a trip at which a bus stands ready for it when the city begins. */
const READY = 420;
/** And at most so long before its time it leaves because others wait behind it. */
const EARLY = 540;

/** For each line, all trips of the same number that begin at the same stop on the same street. */
function poolsOf(buses: BusLine[]): number[][] {
	const places = buses.map((l) =>
		[0, 6, 12].map((back) => pointAt(l.path, Math.max(l.begins - back, 0)).p)
	);
	return buses.map((l, n) =>
		buses.flatMap((o, k) => {
			if (k === n) return [k];
			if (!l.inside[0] || !o.inside[0] || o.line !== l.line) return [];
			const apart = places[n]!.map(([x, z], i) =>
				Math.hypot(x - places[k]![i]![0], z - places[k]![i]![1])
			);
			return Math.max(...apart) < ALIKE ? [k] : [];
		})
	);
}

export class Depot {
	readonly times: Times[];
	readonly pools: number[][];
	/** Departures nobody was there for; the gate reads it. */
	missed = 0;

	constructor(
		private readonly plan: Plan,
		private readonly now: State,
		private readonly room: Room
	) {
		this.times = plan.buses.map((l, n) => timesOf(l, n));
		this.pools = poolsOf(plan.buses);
	}

	private get clock(): number {
		return this.now.clock[0]! * STEP;
	}

	/** Puts a bus on its line, or says that all of them are out. */
	private send(line: number, s: number, halt: number, start: number): boolean {
		const { now, plan } = this;
		for (let i = CARS; i < CARS + BUSES; i++) {
			if (now.path[i] !== -1) continue;
			now.path[i] = plan.busBase + line;
			now.s[i] = s;
			now.v[i] = now.a[i] = now.wait[i] = now.halt[i] = 0;
			now.run[i] = s;
			now.served[i] = halt;
			now.turns[i] = start;
			now.granted[i] = 1;
			now.past[i] = now.past2[i] = now.ahead[i] = now.next[i] = -1;
			return true;
		}
		this.missed++;
		return false;
	}

	/** Every bus where the timetable has it at this moment of the hour. */
	place(hour: number): void {
		const { plan, times, now } = this;
		const day = hour * 3600 + this.clock;
		for (let i = CARS; i < CARS + BUSES; i++) now.path[i] = -1;
		now.busOwed.fill(0);
		this.room.lay(false);
		plan.buses.forEach((l, n) => {
			const t = times[n]!;
			for (const start of t.day) {
				const age = (((day - start) % 86400) + 86400) % 86400;
				if (age > t.lasts) continue;
				let s = placeAfter(l, t, age);
				// A little further back if somebody stands there already.
				for (let k = 0; k < 30 && this.room.crowded(n, s); k++) s -= 14;
				if (s < l.begins || this.room.crowded(n, s)) continue;
				const halt = l.halts.findIndex((h) => h.at > s + 1);
				const set = Math.round((this.clock - age - t.lead) / STEP);
				if (this.send(n, s, halt < 0 ? l.halts.length : halt, set)) this.room.body(-1, n, s, 0);
			}
		});
		this.waiting(hour);
	}

	/** Who will set out next from a stop in the city stands there already. */
	private waiting(hour: number): void {
		const { plan, times, pools } = this;
		plan.buses.forEach((l, n) => {
			// One for all trips of the line that begin here.
			if (!l.inside[0] || Math.min(...pools[n]!) < n) return;
			if (!plan.buses.some((o) => pools[n]!.includes(o.next))) return;
			const soon = pools[n]!.some((k) =>
				times[k]!.hours[hour]!.some((s) => (((s - this.clock) % 3600) + 3600) % 3600 < READY)
			);
			if (!soon || this.room.crowded(n, l.begins)) return;
			const way = this.coming(n, READY).way;
			const to = way < 0 ? n : way;
			if (this.send(to, plan.buses[to]!.begins, 0, 0)) this.room.body(-1, n, l.begins, 0);
		});
	}

	/** Buses that wait for a trip from the stop where a line begins, or are on their way there. */
	private ready(line: number): number {
		const { now, plan } = this;
		const pool = this.pools[line]!;
		let n = 0;
		for (let i = CARS; i < CARS + BUSES; i++) {
			const path = now.path[i]! - plan.busBase;
			const own = plan.buses[path];
			if (!own) continue;
			if (now.served[i] === 0 && pool.includes(path)) n++;
			else if (now.served[i]! >= own.halts.length && pool.includes(own.next)) n++;
		}
		return n;
	}

	/** Trips from there that should have left already. */
	private owed(line: number): number {
		return this.pools[line]!.reduce((n, k) => n + this.now.busOwed[k]!, 0);
	}

	/** Whether two buses are ready for a line already, so that one more goes to its garage. */
	full(line: number): boolean {
		// Whoever asks has arrived and is counted as well.
		return this.ready(line) - 1 > this.owed(line) + 1;
	}

	/** Sends off whoever the timetable has now; a bus that is late leaves when it is there. */
	depart(hour: number): void {
		const { now, plan } = this;
		for (let n = 0; n < plan.buses.length; n++) {
			const t = this.times[n]!;
			now.busOwed[n]! += due(t.hours[hour]!, this.clock, STEP);
			if (now.busOwed[n]! <= 0) continue;
			const line = plan.buses[n]!;
			const set = Math.round((this.clock - t.lead) / STEP);
			if (line.inside[0] && this.release(n, set)) continue;
			if (line.inside[0] && this.ready(n) >= this.owed(n)) continue;
			if (this.room.crowded(n, line.begins)) continue;
			if (this.send(n, line.begins, 0, set) && !line.inside[0]) now.busOwed[n]!--;
		}
	}

	/** The next trip of a line from its first stop within some seconds: which way, and when. */
	private coming(line: number, within: number): { way: number; left: number } {
		const { now } = this;
		const hour = now.hour[0]!;
		const second = ((this.clock % 3600) + 3600) % 3600;
		const next = { way: -1, left: within };
		for (const n of this.pools[line]!) {
			// Trips that have gone already before their time do not count again.
			let gone = -now.busOwed[n]!;
			for (const h of [hour, (hour + 1) % 24])
				for (const s of this.times[n]!.hours[h]!) {
					const left = s - second + (h === hour ? 0 : 3600);
					if (left < 0 || gone-- > 0) continue;
					if (left < next.left) [next.way, next.left] = [n, left];
				}
		}
		return next;
	}

	/** Puts the end of its next trip on the boards of a bus that has come to its first stop. */
	board(i: number): void {
		const n = this.now.path[i]! - this.plan.busBase;
		const { way } = this.coming(n, 3600);
		if (way >= 0) this.change(i, way);
	}

	/** The same place on another way that begins at the same stop. */
	private change(i: number, way: number): void {
		const { now, plan } = this;
		const [from, to] = [plan.buses[now.path[i]! - plan.busBase]!, plan.buses[way]!];
		now.path[i] = plan.busBase + way;
		now.s[i] = to.halts[0]!.at - from.halts[0]!.at + now.s[i]!;
	}

	/** Sends the bus at the first stop off on the next trip before its time. */
	early(line: number): boolean {
		const { way, left } = this.coming(line, EARLY);
		if (way < 0) return false;
		return this.release(way, Math.round((this.clock + left) / STEP));
	}

	/** Lets the bus go that waits at the first stop, on whichever trip of its line is due. */
	private release(n: number, set: number): boolean {
		const { now, plan } = this;
		const pool = this.pools[n]!;
		let who = -1;
		for (let i = CARS; i < CARS + BUSES; i++) {
			const path = now.path[i]! - plan.busBase;
			if (now.served[i] !== 0 || !pool.includes(path)) continue;
			// Its doors have to have been open for a while: whoever waited there gets in.
			if (now.halt[i]! <= 0 || now.halt[i]! > OPEN) continue;
			if (plan.buses[path]!.halts[0]!.at - now.s[i]! > 1.2) continue;
			if (who < 0 || path === n) who = i;
		}
		if (who < 0) return false;
		this.change(who, n);
		now.served[who] = 1;
		now.halt[who] = 0;
		now.turns[who] = set;
		now.busOwed[n]!--;
		return true;
	}
}
