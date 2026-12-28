// The traffic of the streets as somebody on foot, in a seat or at a wheel meets it: trams and buses
// to ride in, parked cars to drive away with, and a word to everybody else that one is in the way.
import type { Bars } from '../traffic/sim/bars';
import type { Fleet } from '../traffic/fleet';
import { Lying } from '../traffic/network/lying';
import type { Place } from '../traffic/parked';
import { SIZE, TRAM } from '../traffic/sim/kinds';
import { carPose, newPose as bodyPose, tramPose } from '../traffic/sim/pose';
import { BUSES, CARS, TRAMS, VEHICLES } from '../traffic/sim/state';
import type { World } from '../traffic/sim/world';
import { BUS_CABIN, TRAM_CABINS } from './cabins';
import type { Wheels } from './drive';
import { MAKES } from './makes';
import { newPose, type Pose, type Ride, type Rides, type Trip } from './ride';
import type { Space } from './space';
import { boxIn, lampsOf, type Yard, yardOf } from './yard';

/** The traffic, with everything a mover needs of it. It gives one of these to the city. */
export type Street = Rides &
	Yard & {
		/** Tells the traffic where one is, so that it brakes; null when nobody is in the way. */
		warn(who: Guest | null): void;
	};
/** Whoever is on the road without being part of the traffic. */
export type Guest = {
	x: number;
	z: number;
	fx: number;
	fz: number;
	v: number;
	half: number;
	wide: number;
};

/** The simulation, once it has a place for somebody who is not part of it. */
export type Road = World & { guest?: ((bars: Bars) => void) | null };

const body = bodyPose();

/** Seconds a door needs to open or to shut. */
const LEAVES = 1.6;

function tramRide(world: World, t: number): Ride {
	const { head, power, middle, tail } = TRAM_CABINS;
	const cabins = world.trams.sections[t]! > 3 ? [head, power, middle, tail] : [head, power, tail];
	return {
		id: `tram-${t}`,
		kind: 'tram',
		cabins,
		pose(_time, k, out) {
			if (world.now.tramRoute[t] === -1) return false;
			tramPose(world, t, k, TRAM.section, body);
			return copy(out);
		},
		trip(_time, out) {
			const { now, plan } = world;
			const run = plan.runs[now.tramRun[t]!];
			const sign = run && plan.tramSigns[plan.service.sign(now.tramRun[t]!, now.tramS[t]!)];
			out.line = sign?.line ?? '';
			out.to = sign?.to ?? '';
			out.speed = now.tramV[t]!;
			out.side = -1;
			out.doors = Math.min(Math.max(now.tramHalt[t]! / LEAVES, 0), 1);
			out.leg = now.tramStop[t]!;
			out.halts = run?.halts;
			out.stop = run?.halts[out.leg]?.name ?? '';
			const stops = plan.tramStops[now.tramRun[t]!];
			out.goal = (stops?.[out.leg] ?? Infinity) - now.tramS[t]!;
		}
	};
}

/** Whether a car is nowhere: gone, or on its way round behind the edge of the drawn world. */
function beyond({ plan, now }: World, i: number): boolean {
	const path = now.path[i]!;
	if (path < plan.lanes || path >= plan.rails) return path === -1;
	return plan.net.links[path - plan.lanes]!.hidden;
}

function busRide(world: World, i: number): Ride {
	return {
		id: `bus-${i}`,
		kind: 'bus',
		cabins: [BUS_CABIN],
		pose(_time, _k, out) {
			if (beyond(world, i)) return false;
			carPose(world, i, 'bus', body);
			return copy(out);
		},
		trip(_time, out: Trip) {
			const { now } = world;
			const runs = world.buses.lineOf(i);
			out.line = runs?.line ?? '';
			out.to = runs?.sign ?? '';
			out.speed = now.v[i]!;
			out.side = -1;
			out.doors = Math.min(Math.max(now.halt[i]! / LEAVES, 0), 1);
			out.leg = now.served[i]!;
			out.halts = runs?.halts;
			out.stop = runs?.halts[out.leg]?.name ?? '';
			out.goal = (runs?.halts[out.leg]?.at ?? Infinity) - now.s[i]!;
		}
	};
}

function copy(out: Pose): true {
	Object.assign(out, body);
	out.lean = 0;
	return true;
}

/** Every metre of every lane, so that a place finds the lanes it blocks. */
export function lanesOf(world: Pick<World, 'plan'>): Lying {
	const { paths, lanes, routes, rails, net } = world.plan;
	const pieces = (path: number) => Math.max(1, Math.ceil(paths.length[path]! / 1.5));
	const all = Array.from({ length: rails + routes.length }, (_, path) => path);
	// Where the drawn world ends, cars come in on hidden links that nobody can stand on.
	const open = all.filter((p) => p < lanes || p >= rails || !net.links[p - lanes]!.hidden);
	return new Lying(
		(path, k, out) => {
			const s = (k / pieces(path)) * paths.length[path]!;
			paths.at(path, s, out);
			return s;
		},
		open.map((path) => [path, pieces(path) + 1])
	);
}

/** Puts a bar across every lane that somebody stands or drives on. */
export function block(lanes: Lying, who: Guest, bars: Bars, rails: number): void {
	const back = new Map<number, { s: number; v: number }>();
	const n = Math.max(1, Math.round(who.half / Math.max(who.wide, 0.5)));
	for (let k = 0; k < n; k++) {
		const o = n === 1 ? 0 : ((k / (n - 1)) * 2 - 1) * (who.half - who.wide);
		for (const q of lanes.around(who.x + who.fx * o, who.z + who.fz * o, who.wide + 1.15)) {
			const v = Math.max((q.dx * who.fx + q.dz * who.fz) * who.v, 0);
			const s = q.s - (q.path >= rails ? 1 : 0.4);
			const old = back.get(q.path);
			if (!old || s < old.s) back.set(q.path, { s, v });
		}
	}
	for (const [path, { s, v }] of back) bars.put(path, Math.max(s, 0.6), v);
}

const drawn = newPose();

/** Puts the boxes of everything that moves near a place into `space`. */
function crowd(world: World, space: Space, x: number, z: number, r: number): void {
	const close = () => Math.abs(body.x - x) < r && Math.abs(body.z - z) < r;
	for (let i = 0; i < VEHICLES; i++) {
		if (world.now.path[i] === -1) continue;
		const kind = world.kinds[i]!;
		carPose(world, i, kind, body);
		if (!close()) continue;
		boxIn(space, body, SIZE[kind]);
		space.boxes[space.crowded - 1]!.drives = world.now.v[i]! > 0.3;
	}
	for (let t = 0; t < TRAMS; t++)
		for (let k = 0; k < world.trams.sections[t]! && world.now.tramRoute[t] !== -1; k++) {
			tramPose(world, t, k, TRAM.section, body);
			if (!close()) continue;
			boxIn(space, body, SECTION);
			space.boxes[space.crowded - 1]!.drives = world.now.tramV[t]! > 0.3;
		}
}
const SECTION = { length: TRAM.section, width: TRAM.width, height: TRAM.height };

/** Those rides that have a body near a place. */
function near(rides: readonly Ride[], time: number, x: number, z: number, r: number, out: Ride[]) {
	let n = 0;
	for (const ride of rides)
		for (let k = 0; k < ride.cabins.length; k++) {
			if (!ride.pose(time, k, drawn)) break;
			if (Math.hypot(drawn.x - x, drawn.z - z) > r + ride.cabins[k]!.length / 2) continue;
			out[n++] = ride;
			break;
		}
	return n;
}

/** Binds the simulation, the cars at the kerb and what draws them. */
export function streetOf(
	world: Road,
	places: Place[],
	fleet: Fleet,
	ids: readonly number[]
): Street {
	const rides = [
		...Array.from({ length: TRAMS }, (_, t) => tramRide(world, t)),
		...Array.from({ length: BUSES }, (_, k) => busRide(world, CARS + k))
	];
	let lanes: Lying | undefined;
	const yard = yardOf(places, (i, w, lit) => {
		const [id, { wheel }] = [ids[i]!, SIZE[places[i]!.kind]];
		// In a small city it gets its body a moment after it has come near.
		if (id < 0) return;
		fleet.place(id, places[i]!, -w.lean, -w.dip);
		const roll = (w.run / wheel) % (Math.PI * 2);
		fleet.drive(id, lampsOf(w, lit), roll, -w.steer, (w.run * 1.25) % (Math.PI * 2));
	});
	return {
		...yard,
		to: (time, hour) => world.to(time, hour),
		// On a phone it takes a moment until everybody is where this second has them.
		near: (time, x, _y, z, r, out) => (world.there ? near(rides, time, x, z, r, out) : 0),
		crowd(space, x, z, r, but) {
			if (world.there) crowd(world, space, x, z, r);
			yard.crowd(space, x, z, r, but);
		},
		warn(who) {
			lanes ??= who ? lanesOf(world) : undefined;
			// Trams and buses look for themselves; the bars are for the cars.
			world.people.walker = who;
			world.guest = who ? (bars) => block(lanes!, who, bars, world.plan.rails) : null;
		}
	};
}

/** Whoever drives, as the traffic sees them. It is written into the same object every frame. */
export function guestOf(w: Wheels, out: Guest): Guest {
	const m = MAKES[w.make];
	out.x = w.x;
	out.z = w.z;
	out.fx = Math.sin(w.yaw);
	out.fz = -Math.cos(w.yaw);
	out.v = w.v;
	out.half = m.length / 2;
	out.wide = m.width / 2;
	return out;
}
