// The order in which the street is furnished. Whoever comes first gets the room: what is fixed to
// the ground, then tables and stalls, then the ways people walk, and last those who only stand.
import type { Kit } from '../../parts';
import type { Thing } from '../catalog';
import { joinChains } from '../chains';
import { fillLoops, type Person, someone } from '../crowd';
import { Floor } from '../floor';
import { layLoops, type Ways } from '../loops';
import { chanceAt } from '../random';
import { readSignals, type Signal } from '../signals';
import { readSpots, readStreets, type Spot, type Street } from '../streets';
import { inBlocks } from '../table';
import { placeSignals, placeSpots, placeStations, placeStops, type Seat } from './kerbside';
import { placeLamps } from './lamps';
import { placeCafes, placeMarket, placeStanders, placeTubs } from './squares';

export type Town = {
	floor: Floor;
	streets: Street[];
	spots: Spot[];
	signals: Signal[];
	ways: Ways;
	people: Person[];
	things: Thing[];
	/** How many of the lamps are on the map; they come first among the lamps. */
	mappedLamps: number;
};

const person = (s: Seat & { arms?: string }): Person =>
	someone(Math.round(chanceAt(s.x, s.z, 7) * 2 ** 30), {
		x: s.x,
		z: s.z,
		y: s.y,
		heading: s.heading,
		doing: s.doing,
		arms: s.arms ?? '',
		place: s.scene,
		seated: ['sit', 'dine', 'rest'].includes(s.doing)
	});

/** Everything about people and furniture that needs no graphics card, so a gate can look at it. */
export function populate(kit: Pick<Kit, 'baked' | 'height' | 'walls'>): Town {
	const { baked, height, walls } = kit;
	const floor = new Floor(baked.ground.arrays, walls);
	const streets = readStreets(baked);
	const spots = readSpots(baked);
	const signals = readSignals(streets, spots);
	// These belong to others, but nobody may walk through them.
	const ROOM: Record<string, number> = { fountain: 4, tree: 0.6, artwork: 1.5 };
	for (const s of spots) if (ROOM[s.kind]) floor.take(s.x, s.z, ROOM[s.kind]!);
	const poles = placeSignals(signals, floor);
	const lamps = placeLamps(spots, streets, floor, kit);
	const stops = placeStops(spots, floor);
	const stations = placeStations(streets, floor);
	const kerb = placeSpots(spots, floor);
	const market = placeMarket(walls.list, floor);
	const cafes = placeCafes(walls.list, floor);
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
	const ways = layLoops(joinChains(streets, floor), floor, signals, height);
	const still = [stops, kerb, market, cafes].flatMap((p) => p.seats.map(person));
	const people = inBlocks([...fillLoops(ways), ...still, ...placeStanders(floor).map(person)]);
	return { floor, streets, spots, signals, ways, people, things, mappedLamps: lamps.mapped };
}
