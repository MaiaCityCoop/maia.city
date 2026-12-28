// Where something that runs on a line opens its doors soon: a tram, a bus, a train.
import { BUS_CABIN, TRAM_CABINS } from '../../move/cabins';
import { lends } from '../../move/lent';
import { newPose, outward } from '../../move/ride';
import type { Spot as Near } from '../../traffic/network/paths';
import { TRAM } from '../../traffic/sim/kinds';
import { carPose, newPose as bodyPose, tramPose } from '../../traffic/sim/pose';
import { BUSES, CARS, TRAMS } from '../../traffic/sim/state';
import type { Offer } from '../offer';
import type { City, Spot } from '../spots';
import { type At, before, free, trip, WAITS } from './free';

/** How far under Marienplatz the platforms lie, metres. */
const DEEPS = [-13, -20, -28] as const;
/** Seconds a walk to another stop is worth, for each metre. */
const FAR = 1 / 25;
/** Metres before its stop within which one that comes is not too soon and not too late. */
const COMES = [45, 700] as const;
/** The same for a train, in seconds; and metres to the platforms one is taken to. */
const TRAIN = [12, 40, 300] as const;
const PLATFORM = 700;

const spot: Near = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
const on = bodyPose();
const at = { x: 0, y: 0, z: 0 };

/** The place before one of these doors of a body in `on`, if one can stand there. */
function beside(city: City, doors: typeof BUS_CABIN.doors): Spot | null {
	for (const door of doors) {
		outward(on, door.at[0] + Math.sign(door.at[0]) * WAITS, 0, door.at[2], at);
		// One looks half along the way to where it comes from.
		const place = free(city, at.x, at.z, Math.atan2(-on.fx, on.fz) + 0.5);
		if (place && !city.town.space.driven(place.x, place.z)) return place;
	}
	return null;
}

/** The place before a door of tram `t` once it stands at `stop`, if one can stand there. */
export function tramDoor(city: City, t: number, stop: number): Spot | null {
	const world = city.world!;
	const { now, trams } = world;
	// Where its bodies will be is where they are as soon as it is there.
	const [was, into] = [now.tramS[t]!, world.into];
	now.tramS[t] = stop;
	world.into = 0;
	const { head, power } = TRAM_CABINS;
	let found: Spot | null = null;
	for (const [body, cabin] of [head, power].entries()) {
		if (found || body >= trams.sections[t]!) continue;
		tramPose(world, t, body, TRAM.section, on);
		found = beside(city, cabin.doors);
	}
	now.tramS[t] = was;
	world.into = into;
	return found;
}

/** Where a tram will open its doors that comes to a stop soon, nearest to `from`. */
export function tram(city: City, from: At): Spot | null {
	const { plan, now } = city.world!;
	let [best, least]: [Spot | null, number] = [null, Infinity];
	for (let t = 0; t < TRAMS; t++) {
		const r = now.tramRoute[t]!;
		const stops = plan.tramStops[now.tramRun[t]!];
		const stop = stops?.[now.tramStop[t]!];
		// At its last stop one would only get on to be put down at the edge of the drawn city.
		const more = stops?.[now.tramStop[t]! + 1] !== undefined;
		if (stop === undefined || !more) continue;
		const gap = stop - now.tramS[t]!;
		// One that is almost there will have shut its doors before anybody has looked round.
		if (gap < COMES[0] || gap > COMES[1]) continue;
		plan.paths.at(plan.rails + r, stop, spot);
		const long = gap / 7 + Math.hypot(spot.x - from.x, spot.z - from.z) * FAR;
		const place = long < least ? tramDoor(city, t, stop) : null;
		if (place) [best, least] = [place, long];
	}
	return best;
}

/** The place before a door of bus `i` once it stands `stop` metres on its way. */
export function busDoor(city: City, i: number, stop: number): Spot | null {
	const world = city.world!;
	const { now } = world;
	const [was, into] = [now.s[i]!, world.into];
	now.s[i] = stop;
	world.into = 0;
	carPose(world, i, 'bus', on);
	now.s[i] = was;
	world.into = into;
	return beside(city, BUS_CABIN.doors);
}

/** Where a bus will open its doors that comes to a stop soon, nearest to `from`. */
export function bus(city: City, from: At): Spot | null {
	const world = city.world!;
	const { plan, now } = world;
	let [best, least]: [Spot | null, number] = [null, Infinity];
	for (let i = CARS; i < CARS + BUSES; i++) {
		const line = world.buses.lineOf(i);
		const halt = line?.halts[now.served[i]!];
		if (!halt || !line!.halts[now.served[i]! + 1]) continue;
		const gap = halt.at - now.s[i]!;
		if (gap < COMES[0] || gap > COMES[1]) continue;
		plan.paths.at(now.path[i]!, halt.at, spot);
		const long = gap / 5 + Math.hypot(spot.x - from.x, spot.z - from.z) * FAR;
		if (long >= least) continue;
		const place = busDoor(city, i, halt.at);
		if (place) [best, least] = [place, long];
	}
	return best;
}

const list: Offer[] = [];
lends(() => (list.length = 0));
const pose = newPose();

/** On the platform, before a door of a train that opens it soon. */
export function train(city: City, from: At, time: number): Spot | null {
	const trains = city.trains!;
	const { hour } = city.town.air;
	let found: Spot | null = null;
	/** Trains whose doors were open when one looked last: they leave before one is there. */
	let open = new Set<string>();
	const [soon, near, late] = TRAIN;
	// The timetable knows every second, so one may look ahead and come back.
	for (let wait = 2; wait < late && !(found && wait > near); wait += 2) {
		trains.to(time + wait, hour);
		const now = new Set<string>();
		for (const deep of DEEPS) {
			const n = trains.near(time + wait, from.x, deep, from.z, PLATFORM, list);
			for (const ride of list.slice(0, n)) {
				ride.trip(time + wait, trip);
				if (trip.doors < 0.5 || now.has(ride.id) || !ride.pose(time + wait, 0, pose)) continue;
				now.add(ride.id);
				if (open.has(ride.id) || wait < soon) continue;
				const place = before(city, ride, time + wait, from);
				const far = (p: At) => Math.hypot(p.x - from.x, p.z - from.z);
				if (place && (!found || far(place) < far(found))) found = place;
			}
		}
		open = now;
	}
	trains.to(time, hour);
	return found;
}
