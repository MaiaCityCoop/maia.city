// The streets with everybody who is on them on foot: what is put into the traffic of a plan so that
// it knows the people, and where the cars at the kerb leave them and their things room. The page and
// the gates ask here, so all of them drive in the same city.
import type { HeightAt } from '../../../city/height';
import { CORE, inBox } from '../../../city/geo';
import type { Outline, Walls } from '../../../city/outlines';
import type { Baked } from '../../parts';
import { townOf } from '../../people/plan/kept';
import { entriesOf } from '../../yards/entry';
import type { Plan } from '../network/plan';
import { type Place, placesToPark } from '../parked';
import { World } from '../sim/world';
import { Folk } from '.';
import { linesBefore } from './crossings';

/** The map, the ground the people walk on and the houses, as the people were given them. */
type Asked = { baked: Baked; height: HeightAt; list: readonly Outline[] };
/** Metres before a gateway where nobody parks: as deep as the widest street has its cars from the
 * front. */
const ENTRY = 9;

/** The traffic of a plan among the people of the town. */
export function peopled(plan: Plan, asked: Asked): World {
	const { ways, people } = townOf(asked);
	const folk = new Folk(plan, ways, people);
	linesBefore(plan, folk.on);
	return new World(plan, folk);
}

/** Every place at the kerb where neither a house, a gateway, a thing nor the way of people is. */
export function parkedIn(plan: Plan, on: HeightAt, walls: Walls, asked: Asked): Place[] {
	const entry = entriesOf(asked.baked.buildings?.arrays, ENTRY);
	const { floor } = townOf(asked);
	const busy = (x: number, z: number) =>
		inBox(x, z, CORE) && (floor.taken(x, z) || floor.walked(x, z));
	const used = (x: number, z: number, r: number) =>
		busy(x, z) || busy(x + r, z) || busy(x - r, z) || busy(x, z + r) || busy(x, z - r);
	return placesToPark(plan, on, (x, z, r) => walls.blocks(x, z, r) || entry(x, z) || used(x, z, r));
}
