// The whole city as a traveller meets it, without a picture: streets and stations, lifts and
// boats. For the gates, and for anything else that wants to send somebody on a journey unseen.
import type { HeightAt } from '../../city/height';
import type { Walls } from '../../city/outlines';
import { waveLand } from '../eisbach/seam';
import { inLake, seamed } from '../lake/seam';
import { inRiver, riverOf } from '../move/river';
import { Space } from '../move/space';
import { streetOf } from '../move/street';
import type { Air } from '../part';
import type { Baked } from '../parts';
import { Fleet as Boats } from '../play/boats/lake/fleet';
import { Boating } from '../play/boats/ride/boating';
import { bridged } from '../riverside/decks';
import type { Fleet } from '../traffic/fleet';
import type { Plan } from '../traffic/network/plan';
import type { Place } from '../traffic/parked';
import { World } from '../traffic/sim/world';
import type { Ways } from '../under/data';
import { Floors } from '../under/floors';
import { Trains } from '../under/trains';
import { TrainRides } from '../under/trains/rides';
import { Busy } from './busy';
import type { Whole } from './crossing';
import { atRed } from './kinds/bus';
import { Hire } from './kinds/water/hire';
import { jetty, wet } from './kinds/water/shore';
import { Lifts } from './lifts';
import { Lines } from './lines';

export type Parts = {
	plan: Plan;
	parked: Place[];
	walls: Walls;
	height: HeightAt;
	baked: Baked;
	ways: Ways;
	air: Air;
	/** The streets with their people (traffic/folk/town.ts); without them nobody else is on foot. */
	world?: World;
};

/** Nobody draws here. */
const unseen = { place() {}, drive() {} } as unknown as Fleet;

export function wholeOf(parts: Parts) {
	const { plan, parked, walls, height, baked, ways, air } = parts;
	const world = parts.world ?? new World(plan);
	const land = waveLand(seamed(height));
	const ground = bridged(land);
	const space = new Space(ground, walls.list, baked);
	space.season(air.season);
	space.rooms.push(riverOf(ground), new Floors(ways), jetty);
	const wetAt = (x: number, y: number, z: number) => (inLake(x, z) ? wet(x, y, z) : inRiver(x, z));
	const street = streetOf(world, parked, unseen, [...parked.keys()]);
	const rides = new TrainRides(new Trains(ways), ways);
	const lines = {
		street: () => new Lines(street, ({ id }, time) => atRed(world, id, time)),
		trains: () => new Lines(rides)
	};
	const lifts = new Lifts(world, parked, { space, wet: wetAt }, walls);
	const boating = new Boating(new Boats());
	boating.out = 20;
	const hire = new Hire(boating, false);
	const [trains, trams] = [lines.trains(), lines.street()];
	const town: Whole['town'] = {
		...{
			space,
			walls,
			air,
			yards: [],
			wet: wetAt,
			busy: new Busy(world, (i) => lifts.away(i)).here
		},
		...{ offers: [trains, trams, lifts, ...hire.offers], hail: lifts, fields: [lifts] }
	};
	return { world, lines, town, trains, street: trams, lifts, hire };
}
