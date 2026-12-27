// Where a car may stop to take somebody along: at a free kerb, not on a crossing or close before a
// light, not at a bus stop, not where a tram has to pass, and not beside parked cars.
import type { Pt } from '../../city/geo';
import { BIKE, CAR, type Lane } from '../traffic/network/lanes';
import { nearest, pointAt } from '../traffic/network/line';
import { along, Near } from '../traffic/network/near';
import type { Spot } from '../traffic/network/paths';
import type { Plan } from '../traffic/network/plan';
import type { Place } from '../traffic/parked';
import { SIZE, TRAM } from '../traffic/sim/kinds';
import { hitting, type Slab, slab } from './slab';
import type { Wheelbase } from './route';

/** Metres kept free before and behind a crossing, more before a light, and around a bus stop. */
const CORNER = 5;
const LIGHT = 10;
const HALT = 14;
/** Metres between the car and the kerb stone, and to a tram that passes. */
const KERB = 0.2;
const TRAIN = 0.55;
/** Metres from which somebody is seen to mean this lane; where the kerb is further off than usual,
 * whoever stands no more than this far behind its stone. */
const REACH = 5.9;
const EDGE = 1.4;
/** Metres from which a parked car matters; the squares they are sorted into, and their numbers. */
const FAR = 12;
const CELL = 16;
const ROW = 4096;
const AROUND = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b] as const));
const none: readonly Place[] = [];

/** Metres along the street in which one gets from the lane to the kerb, `off` metres aside. */
export const slant = (off: number): number => (off < 0.05 ? 0 : 8 + 4 * off);

/** A place at the kerb: where the front bumper stands on a lane, and metres right of its middle. */
export type Halt = { path: number; s: number; off: number };

const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
const mine = slab();
const other = slab();

export class Kerb {
	private readonly rails = new Near();
	private readonly lanes = new Near(REACH + EDGE);
	private readonly middles = new Map<number, Pt[]>();
	private readonly widths = new Map<number, number>();
	/** The parked cars that reach into each square of the city. */
	private readonly yards = new Map<number, Place[]>();

	constructor(
		readonly plan: Plan,
		parked: readonly Place[] = []
	) {
		for (const p of parked) {
			const [i, j] = [Math.floor(p.x / CELL), Math.floor(p.z / CELL)];
			for (const [a, b] of AROUND) {
				const key = (i + a) * ROW + j + b;
				const yard = this.yards.get(key);
				if (yard) yard.push(p);
				else this.yards.set(key, [p]);
			}
		}
		for (const r of plan.routes) for (const q of along(r.line, 0)) this.rails.add(q);
		for (const e of plan.net.graph.edges) {
			this.middles.set(e.id, e.line);
			this.widths.set(e.id, e.width);
		}
		for (const lane of plan.net.lanes)
			for (let s = 1; s < plan.paths.length[lane.id]!; s += 2) {
				plan.paths.at(lane.id, s, spot);
				this.lanes.add({ path: lane.id, s, x: spot.x, z: spot.z, dx: spot.dx, dz: spot.dz });
			}
	}

	/** Metres from the middle of a lane to the kerb on its right. */
	room(path: number, s: number): number {
		const lane = this.plan.net.lanes[path]!;
		const line = this.middles.get(lane.edge)!;
		this.plan.paths.at(path, s, spot);
		const { at } = nearest(line, [spot.x, spot.z]);
		const { p } = pointAt(line, at);
		// Right of a heading (dx, dz) is (-dz, dx).
		const off = (spot.x - p[0]) * -spot.dz + (spot.z - p[1]) * spot.dx;
		return this.widths.get(lane.edge)! / 2 - off;
	}

	/** The lane at the kerb beside somebody on the pavement, and how far along it they stand. */
	beside(x: number, z: number, use: number): { path: number; s: number; far: number } | null {
		let best: { path: number; s: number; far: number } | null = null;
		for (const q of this.lanes.around(x, z, REACH + EDGE)) {
			if (!outer(this.plan.net.lanes[q.path]!, use)) continue;
			const [dx, dz] = [x - q.x, z - q.z];
			const right = dx * -q.dz + dz * q.dx;
			const ahead = dx * q.dx + dz * q.dz;
			if (right < 0.8 || Math.abs(ahead) > 1.2 || (best && right >= best.far)) continue;
			if (right > REACH && right > this.room(q.path, q.s) + EDGE) continue;
			best = { path: q.path, s: q.s + ahead, far: right };
		}
		return best;
	}

	/** Metres right of the lane at which a body may stand with its front at `s`, or null. */
	allows(path: number, s: number, size: Wheelbase, width: number, use: number): number | null {
		const { plan } = this;
		const lane = plan.net.lanes[path];
		if (!lane || !outer(lane, use)) return null;
		const lit = plan.net.graph.junctions[lane.to]?.signalled;
		if (s - size.length < CORNER || s > plan.stop[path]! - (lit ? LIGHT : CORNER)) return null;
		if (plan.busStop[path]! >= 0 && Math.abs(s - size.length / 2 - plan.busStop[path]!) < HALT)
			return null;
		const off = this.room(path, s - size.length / 2) - KERB - width / 2;
		if (off < -0.35) return null;
		const wide = Math.max(off, 0);
		if (s - size.nose - size.base - slant(wide) < 0) return null;
		this.box(path, s, wide, size, width, mine);
		return this.clear(mine) ? wide : null;
	}

	/**
	 * The same for whoever only lets somebody out and has found no kerb for long: in the lane, as a
	 * taxi does, but not on a crossing nor beside the rails.
	 */
	pauses(path: number, s: number, size: Wheelbase, width: number, use: number): number | null {
		const lane = this.plan.net.lanes[path];
		if (!lane || !outer(lane, use) || s < size.length + 1 || s > this.plan.stop[path]! - 1)
			return null;
		this.box(path, s, 0, size, width, mine);
		return this.clear(mine, 0.1) ? 0 : null;
	}

	private box(path: number, s: number, off: number, size: Wheelbase, width: number, out: Slab) {
		this.plan.paths.at(path, s - size.length / 2, spot);
		out.x = spot.x - spot.dz * off;
		out.z = spot.z + spot.dx * off;
		out.fx = spot.dx;
		out.fz = spot.dz;
		out.half = size.length / 2;
		out.wide = width / 2;
	}

	/** Whether nothing that stands and no tram that passes touches a place. */
	clear(at: Slab, more = 0.35): boolean {
		const reach = TRAM.width / 2 + TRAIN;
		for (const k of [-1, -0.5, 0, 0.5, 1]) {
			const [x, z] = [at.x + at.fx * at.half * k, at.z + at.fz * at.half * k];
			for (const _ of this.rails.around(x, z, reach + at.wide)) return false;
		}
		return !this.touches(at, more);
	}

	/** Whether a body touches a parked car. */
	touches(at: Slab, more = 0.12): boolean {
		const [i, j] = [Math.floor(at.x / CELL), Math.floor(at.z / CELL)];
		for (const p of this.yards.get(i * ROW + j) ?? none) {
			if (Math.abs(p.x - at.x) > FAR || Math.abs(p.z - at.z) > FAR) continue;
			const { length, width } = SIZE[p.kind];
			other.x = p.x;
			other.z = p.z;
			other.fx = p.fx;
			other.fz = p.fz;
			other.half = length / 2;
			other.wide = width / 2;
			if (hitting(at, other, more, more / 2)) return true;
		}
		return false;
	}
}

/** Whether nobody of the same kind drives between a lane and the kerb. */
function outer(lane: Lane, use: number): boolean {
	if (!(lane.use & use)) return false;
	return use === CAR ? lane.slot === 0 : use === BIKE && lane.slot <= 0;
}
