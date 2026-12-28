// The one register of everything that stands and lets nobody through. Whoever builds a Space
// (engine/move/space.ts) has all of it: the walker, the drone, whoever steers, and every gate.
//
// How a new asset joins:
//  1. Write a function (ground) => Body[] beside the plan your part is drawn from. It knows the map
//     only (Ground in engine/part.ts): no renderer, no scene, nothing that is built later.
//  2. Name each body with post() or box() (engine/body.ts) or a ring, and a word for what it is. A body is
//     what stops a real one: the trunk and not the twigs, a table with its benches, the plinth.
//  3. Add it to REGISTER under the name your part has in engine/parts.ts. A name that is missing here
//     does not compile. What is there for a part of the year says so in `seasons`.
//     Is it moulded in Clay or a Form anyway? Then `late: bodiesOfMoulds(...)` cuts its bodies out of
//     that very shape, and the part brings the same to the walker (landmarks/index.ts shows how).
//  4. Rooms, decks, water and gravel stay with Indoors on the part (space.ts): say so in `rule`.
//  5. Something moves? Then it is no body; it goes into Space.boxes, or say so in `none`.
//  6. Measure it: bun munich/film/solid.ts <x>,<z> shows what is drawn there beside what is solid.
import { solids as roofSolids } from '../../games/rooftop-football/roof/plan';
import { GAMES } from '../../modules/list';
import { bodiesOf as gameBodies } from '../../modules/play/place';
import type { Ground, Solids } from '../part';
import { hungOver, type Outline, Walls } from '../../city/outlines';
import { hackerMoulds } from '../hacker/bodies';
import { hackerSolids } from '../hacker/seam';
import { STANDING } from '../isar/north/stand';
import { bodiesOfMoulds } from '../mould';
import { waveBoles, waveMould } from '../eisbach/bodies';
import { onWave } from '../eisbach/seam';
import { lintels } from '../landmarks/arches';
import { mouldsOf } from '../landmarks/bodies';
import { MODELS } from '../landmarks/models';
import { viaductSolids } from '../giesing/solids';
import { hedgeMoulds } from '../plants/hedges';
import { made } from '../render/queue';
import { bridgeMoulds } from '../riverside/bridges/bodies';
import { bareOf } from '../riverside/decks';
import { HOUSES } from '../riverside/houses';
import { railsOf } from '../riverside/solids';
import { knows } from './all';
import { fair } from './fair';
import { garden, lakeside } from './parks';
import { modelled, unbuilt } from './plain';
import { blockOf, type Body, type Named, named } from '../body';
import { furniture, stops, trunks } from './street';
import { northWalk } from './walk';

/** What a part says about its bodies: at least one of the first three. */
export type Entry = {
	solids?: Solids;
	/** What is cut out of its moulded shapes (engine/mould) once somebody comes near: in the city
	 * the part brings it to the walker; a gate that wants everything at once asks bodiesOf for it. */
	late?: Solids;
	/** Who else answers for it, and where: rooms with floors and walls of their own. */
	rule?: string;
	/** Why nothing of it stands in anybody's way. */
	none?: string;
	/** What stands there and names no body yet. The goal is that nobody owes anything. */
	owes?: string;
};

/** The houses of the map as they stand: not those that are not drawn and have nothing or bodies of
 * their own in their place (plain.ts), and what hangs over the ways as pieces at the end. */
export function housesOf(list: readonly Outline[]): Outline[] {
	const gone = unbuilt(list);
	return [...list.filter(({ i }) => !gone.has(i)), ...hungOver(list)];
}
const houses = ({ list }: Ground): Body[] => {
	const own = modelled(list);
	return housesOf(list).map((o) => ({ ...blockOf(o), what: 'house', until: own.get(o.i) }));
};

export const REGISTER = {
	// The city's own ground, houses and water; every other name is a part's in engine/parts.ts.
	houses: {
		solids: houses,
		rule: 'rooms (move/rooms.ts), stations and the walls round their stairs (under/rims.ts)'
	},
	'lake and Seehaus': {
		solids: lakeside,
		rule: 'the low railing (lake/shore/bodies.ts), brought with the lake'
	},
	rivers: { rule: 'river (move/river.ts)' },
	sky: { none: 'weather and light' },
	'faces of the houses': { owes: 'goods, racks and steps before the shops' },
	'gateways and yards': { rule: 'yards/gate/solid.ts and yards/court near the eye only' },
	landmarks: {
		solids: ({ list, height }) => named('arch', lintels(list, height)),
		late: ({ height }) => bodiesOfMoulds(mouldsOf(MODELS, height), height)
	},
	riverside: {
		solids: ({ height }) => named('railing', railsOf(bareOf(height))),
		late: ({ height }) => {
			const land = bareOf(height);
			return bodiesOfMoulds([...mouldsOf(HOUSES, land), ...bridgeMoulds(land)], height);
		}
	},
	'beer garden and temple hill': { solids: garden, rule: 'tower and temple (places/floors.ts)' },
	Hackerbrücke: {
		solids: () => named('bridge', hackerSolids()),
		late: ({ height, baked }) =>
			baked?.streets ? bodiesOfMoulds(hackerMoulds(height, baked.streets), height) : [],
		rule: 'platform and under the deck (hacker/seam.ts)'
	},
	'viaduct at Candidplatz': {
		solids: ({ height }) => named('viaduct', viaductSolids(bareOf(height)))
	},
	Theresienwiese: {
		rule: 'rides and tents (wiesn/ride, wiesn/inside)',
		solids: fair,
		owes: 'the vans and stores behind the tents'
	},
	'Stadium on Grünwalder Straße': { rule: 'stands, walls and gangways (stadium/build/solid.ts)' },
	'park furniture by the Isar': {
		rule: "tables and benches stand in the game's manifest (games/table-tennis), below"
	},
	'sports ground on a roof': {
		solids: ({ height }) => roofSolids(height),
		rule: 'the roof and its stairs (games/rooftop-football/roof/plan.ts)'
	},
	'Eisbach wave': {
		solids: ({ height }) => (onWave(height) ? waveBoles(height) : []),
		late: ({ height }) => (onWave(height) ? bodiesOfMoulds([waveMould(height)], height) : [])
	},
	'Isar walk, north': {
		solids: northWalk,
		rule: "the guests' bicycles come with them (isar/solid.ts)"
	},
	'people on the Isar walk, north': { none: 'they walk or lie; crowds are Space.boxes' },
	'Isar walk, south': {
		rule: 'its own bodies, brought when the river is known (isar/solid.ts)'
	},
	'Friedensengel and Muffatwerk': {
		rule: 'cut out of its own shapes as somebody comes near (engine/mould)',
		late: ({ height }) => bodiesOfMoulds(mouldsOf(STANDING, height), height)
	},
	trees: {
		solids: trunks,
		late: ({ baked, height, list }) =>
			bodiesOfMoulds(
				baked?.props ? hedgeMoulds(baked.props.arrays, height, new Walls([...list])) : [],
				height
			),
		rule: 'hedges, as somebody comes near (plants/hedges.ts)',
		owes: 'shrubs higher than a knee'
	},
	traffic: {
		rule: 'cars are Space.boxes (move/street.ts, move/yard.ts), masts come with the wires'
	},
	'S-Bahn at Ostbahnhof': { none: 'trains only, which move' },
	stops: { solids: stops },
	people: { solids: furniture },
	games: {
		solids: ({ height }) => gameBodies(GAMES, height),
		rule: 'floors on roofs (modules/play/place.ts)'
	}
} as const satisfies Record<string, Entry>;

/** Every name the register knows; engine/parts.ts takes the names of its list from here. */
export type PartName = keyof typeof REGISTER;

/** The bodies one part has by the map alone, for a city it comes to later (move/comings.ts). */
export const bodiesOfPart = (of: PartName, ground: Ground): Body[] =>
	(REGISTER[of] as Entry).solids?.(ground) ?? [];

/** Every fixed body of the city with its word and the part it belongs to; `all` also moulds what a
 * running city cuts out of its shapes when somebody comes near, which takes seconds. Parts that are
 * `left` out of a small city have none. */
export function* gathering(
	ground: Ground,
	all = false,
	left?: ReadonlySet<PartName>
): Generator<void, Named[]> {
	const out: Named[] = [];
	for (const [of, entry] of Object.entries(REGISTER) as [PartName, Entry][]) {
		if (left?.has(of)) continue;
		for (const solids of [entry.solids, all ? entry.late : undefined])
			for (const body of solids?.(ground) ?? []) out.push(Object.assign(body, { of }));
		yield;
	}
	return out;
}

/** The same in one go. */
export const bodiesOf = (...asked: Parameters<typeof gathering>): Named[] =>
	made(gathering(...asked));
// Whoever builds a Space by itself gets all of it (all.ts).
knows((ground) => bodiesOf(ground));
