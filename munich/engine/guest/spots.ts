// The nearest place where something can be ridden, for whoever wants to go there without a search:
// before the door of the tram that comes next, on a platform, at a kerb where a car may stop, at a
// bicycle rack, on the jetty beside a boat, on the deck of the wave.
import { HIRE, LEVEL } from '../lake/place';
import { MAKES } from '../move/makes';
import { newPose, outward } from '../move/ride';
import { FREE, freed } from '../move/turn';
import type { Yard } from '../move/yard';
import { START, type Surfing } from '../play/surf/ride/surfing';
import type { Spot as Near } from '../traffic/network/paths';
import { beforeGate } from '../stadium/sit';
import type { World } from '../traffic/sim/world';
import { beforeYard, fromStreet } from '../yards/life/mouth';
import { car } from './kinds/car';
import type { Hire } from './kinds/water/hire';
import type { Lifts } from './lifts';
import type { Offers } from './offer';
import { type At, free } from './spot/free';
import { bus, train, tram } from './spot/lines';
import { shoreFor } from './swim/shores';
import type { Waters } from './swim/waters';
import { beforeRide, beforeTent } from '../wiesn/visit/spots';
import type { Town } from './travel';

export type Spot = { x: number; y: number; z: number; yaw: number };
/** What the city has to ride, as far as it is there. */
export type City = {
	town: Town;
	world?: World;
	lifts?: Lifts;
	hire?: Hire;
	surfing?: Surfing;
	/** The river, for whoever wants to swim in it. */
	waters?: Waters;
	/** Bicycles at their racks, and how many there are. */
	racks?: { yard: Yard; count: number };
	/** The trains. */
	trains?: Offers;
	/** The fair on the Theresienwiese: it stands in autumn. */
	fair?: Offers;
};
export const WISHES = [
	...(['tram', 'bus', 'train', 'lift', 'bicycle', 'boat', 'wave', 'swim'] as const),
	...(['yard', 'match', 'tent', 'fair'] as const)
] as const;
export type Wanted = (typeof WISHES)[number];

/** Kerbs that are asked whether a taxi could come to them. */
const ASKED = 24;
/** Bicycles that are looked at, and ways of getting one out of its rack that are easy enough. */
const BIKES = 40;
const EASY = 30;

/** Marienplatz: the U-Bahn and the S-Bahn meet under it. */
const HEART: At = { x: 0, z: 0 };

const spot: Near = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
const pose = newPose();
const at = { x: 0, y: 0, z: 0 };

/** On the pavement, where a hand held out is seen and a car can stop, as the traffic will be. */
function lift(city: City, from: At, time: number): Spot | null {
	const { plan } = city.world!;
	const lifts = city.lifts!;
	const list: { place: At; yaw: number; far: number }[] = [];
	for (const lane of plan.net.lanes) {
		if (lane.slot > 0) continue;
		for (let s = 14; s < plan.paths.length[lane.id]! - 14; s += 9) {
			plan.paths.at(lane.id, s, spot);
			// Where many drive somebody stops sooner.
			const far =
				Math.hypot(spot.x - from.x, spot.z - from.z) - 260 * Math.min(plan.draw[lane.id]!, 1);
			const off = lifts.kerb.room(lane.id, s) + 0.55;
			const place = { x: spot.x - spot.dz * off, z: spot.z + spot.dx * off };
			if (off > 5.5 || city.town.space.driven(place.x, place.z)) continue;
			list.push({ place, far, yaw: Math.atan2(spot.dx, -spot.dz) - 2.4 });
		}
	}
	list.sort((a, b) => a.far - b.far);
	let [first, asked]: [Spot | null, number] = [null, 0];
	for (const { place, yaw } of list) {
		const stands = free(city, place.x, place.z, yaw);
		if (!stands || !lifts.places.halts(car, 'saloon', stands).length) continue;
		// Beside a parked car the key would take that one.
		if (city.town.yards.some((yard) => yard.parked(place.x, place.z, 2) >= 0)) continue;
		if (lifts.comes(stands, time)) return stands;
		first ??= stands;
		if (++asked >= ASKED) break;
	}
	return first;
}

/** Beside the nearest bicycle, looking at it. */
function bicycle(city: City, from: At): Spot | null {
	const { yard, count } = city.racks!;
	const list = Array.from({ length: count }, (_, i) => ({ p: yard.place(i), i }))
		.filter(({ p }) => p.kind === 'bike')
		.map(({ p, i }) => ({ p, i, far: Math.hypot(p.x - from.x, p.z - from.z) }))
		.sort((a, b) => a.far - b.far);
	const { space } = city.town;
	for (const { p, i } of list.slice(0, BIKES)) {
		// Not where the next bicycle in the rack stands.
		space.crowded = 0;
		yard.crowd(space, p.x, p.z, 20, i);
		// Nor where one could not ride off.
		const mine = { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.fx, -p.fz) };
		if (freed({ make: 'bike', ...mine }, space, EASY) < FREE) continue;
		space.crowded = 0;
		yard.crowd(space, p.x, p.z, 8, -1);
		const half = MAKES.bike.length / 2;
		for (const [side, ahead] of [
			[0.9, 0],
			[-0.9, 0],
			[0.3, -half - 0.5],
			[0.3, half + 0.5]
		] as const) {
			outward(p, side, 0, ahead, at);
			const spot = free(city, at.x, at.z, Math.atan2(p.x - at.x, -(p.z - at.z)));
			if (spot) return spot;
		}
	}
	return null;
}

/** On the planks at the stern of a boat one may row oneself. */
function boat({ hire }: City, time: number): Spot | null {
	const { boats, absent } = hire!.own;
	const own = boats.find((b) => b.kind === 'rowboat' && !absent(b.berthNo));
	if (!own?.pose(time, 0, pose)) return null;
	outward(pose, 0.2, 0, -3.3, at);
	return { x: at.x, y: LEVEL + HIRE.deck, z: at.z, yaw: Math.atan2(pose.fx, -pose.fz) };
}

/** On the pavement before the gateway of a yard, looking in. */
function backYard(city: City, from: At): Spot | null {
	const { space, walls } = city.town;
	const ways = walls ? fromStreet(walls.list, space.height) : [];
	return beforeYard(ways, from, (x, z, yaw) => (space.driven(x, z) ? null : free(city, x, z, yaw)));
}

/** The nearest spot for a wish, as seen from `from`; null when the city has nothing of the kind. */
export function spotFor(wish: Wanted, city: City, from: At, time: number): Spot | null {
	// The streets as they are at that second, or a tram would be waited for that is elsewhere.
	city.world?.to(time, city.town.air.hour);
	switch (wish) {
		case 'tram':
			return city.world ? tram(city, from) : null;
		case 'bus':
			return city.world ? bus(city, from) : null;
		case 'train':
			// Far from every platform one is taken to the ones under Marienplatz.
			return city.trains ? (train(city, from, time) ?? train(city, HEART, time)) : null;
		case 'lift':
			return city.lifts ? lift(city, from, time) : null;
		case 'bicycle':
			return city.racks ? bicycle(city, from) : null;
		case 'boat':
			return city.hire ? boat(city, time) : null;
		case 'swim':
			return city.waters ? shoreFor(city.waters, city.town.space, from) : null;
		case 'yard':
			return backYard(city, from);
		case 'match':
			return beforeGate();
		case 'tent':
			return beforeTent(from, city.town.space.height);
		case 'fair':
			return beforeRide(from, city.town.space.height);
		case 'wave': {
			if (!city.surfing) return null;
			const { x, z } = START;
			const y = city.town.space.floor(x - 0.8, city.town.space.height(x - 0.8, z) + 0.5, z);
			return { x: x - 0.8, y, z, yaw: Math.PI / 2 };
		}
	}
}
