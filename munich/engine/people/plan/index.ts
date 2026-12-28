// The order in which the street is furnished. Whoever comes first gets the room: what is fixed to
// the ground, then tables and stalls, then the ways people walk, and last those who only stand.
import { readLetters, readLines, readStands } from '../../lines';
import type { Kit } from '../../parts';
import { made, pause } from '../../render/queue';
import type { Thing } from '../catalog';
import { joinChains } from '../chains';
import { filling, idleArms, type Person, someone } from '../crowd';
import { Floor } from '../floor';
import type { Ways } from '../loops';
import { chanceAt } from '../random';
import { type Signal, signalling } from '../signals';
import { readSpots, readStreets, type Spot, type Street } from '../streets';
import { inBlocks } from '../table';
import { entriesOf } from '../../yards/entry';
import type { Behind } from './behind';
import { type Bodies, bodiesFor, sweeping } from './bodies';
import {
	type Plan,
	placeSignals,
	placeSpots,
	placeStations,
	placeStops,
	type Seat
} from './kerbside';
import { lighting } from './lamps';
import { looping } from './lay';
import { SWEPT } from './route';
import { keepTime, parting, Places } from './meet';
import { pavements } from './pavements';
import { placeCorners, placeWindows } from './stopped';
import { placeCafes, placeMarket, placeStanders, placeTubs } from './squares';

export type Town = {
	floor: Floor;
	/** What the ways were laid round. */
	bodies: Bodies;
	streets: Street[];
	spots: Spot[];
	signals: Signal[];
	ways: Ways;
	people: Person[];
	things: Thing[];
	/** How many of the lamps are on the map; they come first among the lamps. */
	mappedLamps: number;
	/** Who of them lets somebody pass, as soon as there is traffic among them. */
	behind?: Behind;
};

/** Half the breadth of somebody who stands. */
const STANDS = 0.22;

const person = (s: Seat & { arms?: string }): Person => {
	const seed = Math.round(chanceAt(s.x, s.z, 7) * 2 ** 30);
	return someone(seed, {
		x: s.x,
		z: s.z,
		y: s.y,
		heading: s.heading,
		doing: s.doing,
		arms: s.arms || idleArms(seed, s.doing),
		place: s.scene,
		seated: ['sit', 'dine', 'rest'].includes(s.doing)
	});
};

/** Everything about people and furniture that needs no graphics card, so a gate can look at it. */
export const populate = (kit: Laid): Town => made(peopling(kit));

type Laid = Pick<Kit, 'baked' | 'height' | 'walls'>;
/** The same step by step: all of it is seconds of work. */
export function* peopling(kit: Laid): Generator<void, Town> {
	const { baked, height, walls } = kit;
	const floor = yield* new Floor().laying(baked.ground.arrays, walls);
	const streets = readStreets(baked);
	const spots = readSpots(baked);
	const signals = yield* signalling(streets, spots);
	// These belong to others, but nobody may walk through them.
	const ROOM: Record<string, number> = { fountain: 4, tree: 0.6, artwork: 1.5 };
	for (const s of spots) if (ROOM[s.kind]) floor.take(s.x, s.z, ROOM[s.kind]!);
	const stops = placeStops(baked.lines ? readStands(baked.lines) : [], floor);
	const stations = placeStations(baked.lines ? readLetters(baked.lines) : [], floor);
	const poles = placeSignals(signals, floor);
	const entry = yield* pause(entriesOf(baked.buildings?.arrays, 3, 0.2));
	const lamps = yield* lighting(spots, streets, floor, { walls, height, entry });
	const kerb = yield* placeSpots(spots, floor);
	const [market, cafes] = [placeMarket(walls.list, floor), placeCafes(walls.list, floor)].map(
		({ things, seats }) => ({
			things: things.filter(({ x, z }) => !entry(x, z)),
			seats: seats.filter(({ x, z }) => !entry(x, z))
		})
	) as [Plan, Plan];
	const things = [
		...lamps.things,
		...poles,
		...stops.things,
		...stations,
		...kerb.things,
		...market.things,
		...cafes.things,
		...placeTubs(cafes, floor)
	];
	yield;
	const joined = yield* joinChains(streets, floor);
	const chains = [...joined, ...(yield* pavements(streets, floor))];
	const stopped = yield* placeWindows(chains, floor, walls);
	const still = [stops, kerb, market, cafes].flatMap((p) => p.seats.map(person));
	const bodies = yield* bodiesFor(things, spots, baked);
	for (const { x, z, seated } of [...stopped.map(person), ...still])
		if (!seated) bodies.post(x, z, STANDS);
	const buses = baked.lines ? readLines(baked.lines).filter(({ kind }) => kind === 'bus') : [];
	yield;
	const swept = yield* sweeping(
		streets,
		floor,
		buses.map(({ way }) => way)
	);
	const ways = yield* looping(chains, { floor, bodies, swept, signals, height });
	const places = yield* pause(new Places(ways));
	const meetings = yield* places.touching();
	keepTime(ways.loops, meetings);
	yield;
	const walking = yield* parting(yield* filling(ways), ways, meetings);
	// The plan of the ground knows a slanting wall by half metres only; the walls know it exactly.
	const gathered = [...placeStanders(floor), ...placeCorners(signals, floor)].filter(
		({ x, z }) =>
			places.calm(x, z) &&
			bodies.gap(x, z) > STANDS &&
			swept.gap(x, z) > SWEPT &&
			floor.room(x, z, 1, (a, b) => !floor.driven(a, b))
	);
	const standing = [...stopped, ...gathered].filter((p) => !walls.blocks(p.x, p.z, 0.12));
	yield;
	const people = yield* pause(inBlocks([...walking, ...still, ...standing.map(person)]));
	yield* pause(bodies.rest());
	return {
		floor,
		bodies,
		streets,
		spots,
		signals,
		ways,
		people,
		things,
		mappedLamps: lamps.mapped
	};
}
