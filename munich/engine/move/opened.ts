// What somebody who moves through the city needs of it, made one piece after the other: all that is
// solid, the garage, the people aboard trams and buses, whoever takes one along, one's own body. In
// one go it took seconds, and the picture stood still for as long. Whoever has no picture to keep
// moving, a film or a gate, takes all pieces at once (made in render/queue.ts).
import { restOutlines } from '../../city/outlines';
import type { City } from '../city';
import { Guests } from '../guest';
import { dressing, type Guest } from '../guest/body';
import { Kerb } from '../guest/kerb';
import { Company } from '../guest/kinds/company';
import { SwimLook } from '../guest/swim/look';
import type { Part } from '../part';
import type { Kit } from '../parts';
import { made, pause } from '../render/queue';
import { bridged } from '../riverside/decks';
import type { Rooms } from '../rooms';
import { gathering } from '../solid/register';
import type { WaterPart } from '../water';
import type { View } from '../zoom';
import { type Comings, follow, joined, wave } from './comings';
import { Garage, modelling } from './garage';
import { Inside } from './inside';
import { type Mover, newMover, type Town } from './mover';
import type { Offers } from './offers';
import { Passers } from './passers';
import type { Rides } from './ride';
import { riverOf } from './river';
import { roomsOf } from './rooms';
import { FIRST, Shed } from './shed';
import type { Indoors, Space } from './space';
import { spacing } from './spacing';
import { standsOf } from './stands';
import { wholeMap } from '../whole';
import type { Yard } from './yard';

/** The city as far as it is open to us; what is missing is done without. */
type Open = {
	kit?: Pick<Kit, 'baked' | 'height' | 'left'>;
	rooms?: Rooms;
	/** The stations: floors to walk on, and the trains that stop there. */
	under?: { floors: Indoors; mouths: Indoors; rides: Rides };
	parts?: readonly (Part & Offers)[];
	standing?: Comings;
};

/** Everything in which somebody can bump into something. */
function* spaceOf(city: City): Generator<void, { space: Space; leave: () => void }> {
	const { kit, rooms, under, parts = [], standing } = city as unknown as Open;
	const list = city.walls?.list ?? [];
	// Bridges and rivers are part of the ground one walks on; the map's land knows neither.
	const height = bridged(city.height);
	// What stands there comes from the map's own land, which knows the walk along the Isar.
	const ground = { height: kit?.height ?? height, list, baked: kit?.baked };
	const bodies = yield* gathering(ground, false, kit?.left);
	const space = yield* pause(yield* spacing(height, list, kit?.baked, bodies));
	space.rooms.push(riverOf(height));
	if (rooms) space.rooms.push(roomsOf(rooms, height));
	if (under) space.rooms.push(under.floors, under.mouths);
	return { space, leave: follow(standing, parts, space) };
}

/** Who drives, waits and walks there, for whoever is among them. */
function townOf(city: City, space: Space, yard: Yard): Town & { passers: Passers[] } {
	const { under, parts = [] } = city as unknown as Open;
	const street = parts.find((p) => p.street)?.street;
	const rides = [...parts.flatMap((p) => p.rides ?? []), ...(under ? [under.rides] : [])];
	const passers = parts.flatMap(({ walkers }) => (walkers ? [new Passers(walkers)] : []));
	return {
		space,
		passers,
		...{ walls: city.walls, air: city.air, street },
		rides: street ? [street, ...rides] : rides,
		yards: [yard, ...(street ? [street] : []), ...(passers as unknown as Yard[])]
	};
}

/** Whoever stops for a thumb, the boats, the wave, the water and the games, as far as they are there. */
function* guestsOf(city: City, mover: Mover, town: Town): Generator<void, Guests> {
	const { parts = [] } = city as unknown as Open;
	const road = parts.find((p) => p.road)?.road;
	const dataOf = (name: string) => city.scene.getObjectByName(name)?.userData;
	const water = parts.find((p) => 'sheet' in p) as WaterPart | undefined;
	const kerb = road && (yield* pause(new Kerb(road.world.plan, road.parked)));
	const company = road && (yield* pause(new Company(yield* modelling(Company.shown))));
	const found = { road, kerb, company, ...dataOf('boats'), ...dataOf('games') };
	return new Guests(mover, town, { ...found, sheet: water?.sheet, surfing: wave(city.scene) });
}

export type Own = {
	mover: Mover;
	town: Town;
	passers: Passers[];
	shed: Shed;
	/** What one sees of a tram or a bus from within. */
	cars: Inside;
	guests: Guests;
	body: Guest;
	swim?: SwimLook;
	/** The city need not say any more who comes to it and who goes. */
	leave: () => void;
};

export function* opening(city: City, view: View): Generator<void, Own> {
	const { kit, rooms, parts = [], standing } = city as unknown as Open;
	const { space, leave } = yield* pause(yield* spaceOf(city));
	const stands = yield* pause(standsOf(space, wholeMap(kit?.baked)));
	const garage = new Garage(FIRST + stands.length, yield* modelling());
	garage.full();
	const shed = yield* pause(new Shed(garage, stands));
	const cars = yield* pause(new Inside(rooms));
	const { passers, ...town } = townOf(city, space, shed.yard);
	const mover = newMover(view);
	const guests = yield* pause(yield* guestsOf(city, mover, town));
	const goes = joined(standing, parts, guests);
	const body = yield* pause(yield* dressing(city.renderer));
	// Nobody builds from the houses' outlines any more; whoever still asks for one gets it made.
	restOutlines(city.walls?.list ?? []);
	const gone = () => {
		goes();
		leave();
	};
	const own = { mover, town, passers, shed, cars, guests, body, leave: gone };
	const water = parts.find((p) => 'sheet' in p) as WaterPart | undefined;
	if (!guests.swim) return own;
	return { ...own, swim: new SwimLook(city, guests.swim, body, mover, water!) };
}

/** All of it at once. */
export const opened = (city: City, view: View): Own => made(opening(city, view));
