// Where buses and trams lie on the ground, and where the next one still has room. Cars are not on
// it: a bus meets them on the lanes it shares with them.
import { pathAt, trackAt } from '../../network/contacts';
import type { Spot } from '../../network/paths';
import type { Plan } from '../../network/plan';
import { SIZE } from '../kinds';
import { BUSES, CARS, type State, TRAMS } from '../state';
import { Ground, MARK } from './ground';

export const LENGTH = SIZE.bus.length;
/** Metres between the middles of two buses that pass each other, and around a place in which a mark
 * of somebody beside it may lie. */
export const BESIDE = 2.68;
export const AROUND = 3;
/** The same between a bus and a tram, and how far ahead a tram looks for buses. */
export const RAILS = 2.62;
/** The same between two that meet side by side, each on its own half: with a bus, with a tram. */
export const MEET = 2.58;
export const MEET_RAILS = 2.46;
const SIGHT = 80;
/** Metres behind a bus at a stop in which others may wait for it. */
const QUEUE = 60;
/** So many cars behind it, this near, are a queue that a bus does not keep waiting for its clock. */
const [MANY, CLOSE] = [3, 26];

/** Metres in which a bus cannot stop any more, and the right to them: that beats any other. */
export const firmOf = (v: number) => (v * v) / 8;
export const FIRM = 2e6;

const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

export class Room {
	readonly ground = new Ground();
	/** What a tram met last: metres to a bus in front of it, and how fast that drives. */
	lead = SIGHT;
	leadV = 40;

	constructor(
		private readonly plan: Plan,
		private readonly now: State,
		private readonly carLength: Float32Array,
		private readonly tramLength: Float32Array
	) {}

	/** Lays everybody long on the ground: buses by their number, trams after them. */
	lay(buses: boolean): void {
		const { now, plan } = this;
		this.ground.clear();
		for (let t = 0; t < TRAMS; t++) this.tram(t);
		if (!buses) return;
		for (let k = 0; k < BUSES; k++) {
			const line = now.path[CARS + k]! - plan.busBase;
			if (line >= 0) this.body(k, line, now.s[CARS + k]!, now.v[CARS + k]!);
		}
	}

	private tram(t: number): void {
		const { now, plan } = this;
		const route = now.tramRoute[t]!;
		if (route === -1) return;
		const path = plan.rails + route;
		const long = plan.paths.length[path]!;
		for (let d = MARK / 2; d < this.tramLength[t]!; d += MARK) {
			const s = now.tramS[t]! - d;
			if (s < 0 || s > long) continue;
			this.ground.put(BUSES + t, plan.paths.at(path, s, spot), now.tramV[t]!, 0);
		}
	}

	body(who: number, line: number, s: number, v: number): void {
		for (let d = MARK / 2; d < LENGTH; d += MARK) {
			this.plan.paths.at(this.plan.busBase + line, s - d, spot);
			this.ground.put(who, spot, v, 0);
		}
	}

	/** Marks the ground somebody will roll over next, up to whoever stands in the way. */
	claim(who: number, path: number, s: number, far: number, right: number, v = 0): number {
		const { plan, ground } = this;
		const long = plan.paths.length[path]!;
		let d = MARK / 2;
		for (; d < far && s + d < long; d += MARK) {
			plan.paths.at(path, s + d, spot);
			if (ground.taken(who, spot.x, spot.z, 2.2)) break;
			ground.put(who, spot, 0, d < firmOf(v) ? FIRM + right : right);
		}
		return d;
	}

	/** Whether a bus put down here would stand in somebody. */
	crowded(line: number, s: number): boolean {
		for (let d = -MARK * 2; d < LENGTH + MARK * 2; d += MARK) {
			this.plan.paths.at(this.plan.busBase + line, s - d, spot);
			if (this.ground.taken(-2, spot.x, spot.z, AROUND)) return true;
		}
		const { now, plan } = this;
		for (const c of plan.byBus[line]!) {
			if (c.t0 > s + 2) break;
			if (c.t1 < s - LENGTH - 2) continue;
			for (let i = now.last[c.path]!; i !== -1; i = now.ahead[i]!) {
				if (now.s[i]! < c.p0 || now.s[i]! - this.carLength[i]! > c.p1) continue;
				const at = c.same ? trackAt(c, now.s[i]!) : s;
				if (at > s - LENGTH - 1 && at - this.carLength[i]! < s + 1) return true;
			}
		}
		return false;
	}

	/** Whether a queue of cars stands behind a bus on a lane that it fills. */
	private queued(i: number): boolean {
		const { now, plan } = this;
		const tail = now.s[i]! - LENGTH;
		for (const c of plan.byBus[now.path[i]! - plan.busBase]!) {
			if (c.t0 > now.s[i]!) break;
			if (!c.same || c.path >= plan.rails || c.t1 < tail) continue;
			const at = pathAt(c, Math.max(tail, c.t0));
			let many = 0;
			for (let k = now.last[c.path]!; k !== -1; k = now.ahead[k]!)
				if (now.v[k]! < 0.4 && now.s[k]! > at - CLOSE && now.s[k]! < at + 0.5) many++;
			if (many >= MANY) return true;
		}
		return false;
	}

	/** Whether others wait behind for this one: a queue of cars, or another bus, close or before the
	 * last junction. */
	pressed(i: number): boolean {
		if (this.queued(i)) return true;
		const { now, plan, ground } = this;
		const path = now.path[i]!;
		for (let back = 3; back < QUEUE; back += 4) {
			plan.paths.at(path, now.s[i]! - LENGTH - back, spot);
			const n = ground.around(i - CARS, spot.x, spot.z, 2.2);
			for (let k = 0; k < n; k++) {
				const m = ground.found[k]!;
				const who = ground.who[m]!;
				if (ground.right[m] !== 0 || ground.v[m]! > 0.4) continue;
				const same = ground.dx[m]! * spot.dx + ground.dz[m]! * spot.dz > 0.6;
				// Further back only a bus that would drive on if it could.
				if (same && (back < 8 || (who < BUSES && now.halt[CARS + who]! <= 0))) return true;
			}
		}
		return false;
	}

	/** What a tram sees of the buses in front: `lead` metres to one that drives at `leadV`. */
	before(path: number, s: number, v: number): this {
		const { ground } = this;
		const end = this.plan.paths.length[path]!;
		this.lead = SIGHT;
		this.leadV = 40;
		const far = Math.min((v * v) / 2 + 14, SIGHT);
		for (let g = MARK / 2; g < far && s + g < end; g += MARK) {
			if (s + g < 0) continue;
			this.plan.paths.at(path, s + g, spot);
			const n = ground.around(-2, spot.x, spot.z, RAILS);
			for (let k = 0; k < n; k++) {
				const m = ground.found[k]!;
				if (ground.who[m]! >= BUSES || ground.right[m] !== 0) continue;
				const along = (ground.x[m]! - spot.x) * spot.dx + (ground.z[m]! - spot.z) * spot.dz;
				const dot = ground.dx[m]! * spot.dx + ground.dz[m]! * spot.dz;
				const [ax, az] = [ground.x[m]! - spot.x, ground.z[m]! - spot.z];
				if (dot < -0.9 && Math.abs(ax * spot.dz - az * spot.dx) > MEET_RAILS) continue;
				// A tram that touches a bus already drives on: it cannot swerve, and nobody else can help.
				if (g + along > 1.6 && g + along - 1.6 < this.lead) {
					this.lead = g + along - 1.6;
					this.leadV = ground.v[m]! * Math.max(dot, 0);
				}
			}
			if (this.lead < g - MARK) break;
		}
		return this;
	}
}
