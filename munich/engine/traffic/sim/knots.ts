// Who may enter which knot of points and crossings, and how far it is to the tram in front.
import { trackAt } from '../network/contacts';
import type { Ahead } from '../network/lines/ahead';
import { type Holds, holdsOf } from '../network/lines/holds';
import { backTo, type Knot } from '../network/lines/rails';
import type { Plan } from '../network/plan';
import { type State, TRAMS } from './state';

const NOBODY = -1;
/** Metres kept free behind a knot before one goes in, besides the tram itself. */
const ROOM = 4;
/** Metres a second below which a car on the track counts as standing. */
const STANDS = 1;

export class Knots {
	readonly holds: Holds[];

	constructor(
		private readonly plan: Plan,
		private readonly now: State,
		private readonly length: Float32Array,
		private readonly carLength: Float32Array,
		private readonly roads: Ahead[]
	) {
		const { net, lanes, rails } = plan;
		const junctionOf = (path: number) =>
			path >= lanes && path < rails ? net.links[path - lanes]!.junction : -9;
		this.holds = plan.byRoute.map((list, r) => {
			const stops = plan.runs.flatMap((run, i) => (run.route === r ? plan.tramStops[i]! : []));
			return holdsOf(plan.tramRails.knots[r]!, list, stops, junctionOf);
		});
	}

	/** The last knot of a route whose place to wait lies behind `s`: whoever is there has it. */
	passed(route: number, s: number): number {
		const { at } = this.holds[route]!;
		let k = NOBODY;
		while (k + 1 < at.length && at[k + 1]! < s) k++;
		return k;
	}

	/** Metres to the back of tram j along the way of tram t, or Infinity when it is not on it. */
	gap(t: number, j: number): number {
		const { now, plan } = this;
		const [r, s] = [now.tramRoute[t]!, now.tramS[t]!];
		const [q, sj] = [now.tramRoute[j]!, now.tramS[j]!];
		const tail = sj - this.length[j]!;
		let best = Infinity;
		if (q === r && (sj > s || (sj === s && j < t))) best = tail - s;
		for (const m of plan.tramRails.between(r, q)) {
			if (m.t1 < s - 1 || sj < m.p0 || tail > m.p1) continue;
			if (!m.same) {
				if (m.t0 > s - 1) best = Math.min(best, m.t0 - 1 - s);
				continue;
			}
			// Beside each other before the points, the one whose nose is further on goes first.
			const nose = backTo(m, sj);
			if (s > m.t0 && (nose < s || (nose === s && j > t))) continue;
			best = Math.min(best, (tail < m.p0 ? m.t0 - 3 : backTo(m, tail)) - s);
		}
		return best;
	}

	/** Whether a tram just put down stands free of all others and of the knots they are in. */
	clear(t: number): boolean {
		const { now, plan } = this;
		const [r, s] = [now.tramRoute[t]!, now.tramS[t]!];
		const tail = s - this.length[t]!;
		for (let j = 0; j < TRAMS; j++) {
			if (j === t || now.tramRun[j] === NOBODY) continue;
			const [q, sj] = [now.tramRoute[j]!, now.tramS[j]!];
			const back = sj - this.length[j]!;
			if (q === r && back < s + 8 && tail < sj + 8) return false;
			for (const m of plan.tramRails.between(r, q)) {
				if (m.t0 > s + 8 || m.t1 < tail - 8 || m.p0 > sj + 8 || m.p1 < back - 8) continue;
				if (!m.same) return false;
				if (backTo(m, back) < s + 8 && tail < backTo(m, sj) + 8) return false;
			}
		}
		const { at } = this.holds[r]!;
		return !plan.tramRails.knots[r]!.some(
			(knot, k) => at[k]! < s && knot.to > tail && !this.free(t, knot)
		);
	}

	/** Whether nobody in a knot is in the way of tram t, and there is room for it behind the knot. */
	free(t: number, knot: Knot): boolean {
		const { now, plan } = this;
		const [r, s] = [now.tramRoute[t]!, now.tramS[t]!];
		const { knots } = plan.tramRails;
		for (let j = 0; j < TRAMS; j++) {
			const q = now.tramRoute[j]!;
			if (j === t || q === NOBODY) continue;
			if (this.gap(t, j) + s < knot.to + this.length[t]! + ROOM) return false;
			const tail = now.tramS[j]! - this.length[j]!;
			for (let k = now.tramGrant[j]!; k >= 0; k--) {
				const own = knots[q]![k]!;
				if (own.to < tail) break;
				if (own.id === knot.id && plan.tramRails.cross(r, q, knot, own, tail)) return false;
			}
		}
		return true;
	}

	/** Whether cars stand on the track behind a knot, so that the tail would stay in it. */
	queued(t: number, knot: Knot): boolean {
		const { now, plan } = this;
		const [r, s] = [now.tramRoute[t]!, now.tramS[t]!];
		const road = this.roads[r]!;
		const end = knot.to + this.length[t]! + ROOM;
		for (let k = road.from(Math.max(s, knot.from)); k < road.list.length; k++) {
			const c = road.list[k]!;
			if (c.t0 > end) break;
			if (!c.same || c.path >= plan.rails) continue;
			for (let i = now.last[c.path]!; i !== NOBODY; i = now.ahead[i]!) {
				const back = now.s[i]! - this.carLength[i]!;
				if (now.v[i]! > STANDS || now.s[i]! < c.p0 || back > c.p1) continue;
				const at = trackAt(c, Math.max(back, c.p0));
				if (at > Math.max(s, knot.from) && at < end) return true;
			}
		}
		return false;
	}
}
