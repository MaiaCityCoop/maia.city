// The streets with everybody who is on them on foot: what is put into the traffic of a plan so that
// it knows the people, and where the cars at the kerb leave them and their things room. The page and
// the gates ask here, so all of them drive in the same city.
import type { HeightAt } from '../../../city/height';
import { CORE, inBox } from '../../../city/geo';
import type { Outline, Walls } from '../../../city/outlines';
import type { Baked } from '../../parts';
import type { Behind } from '../../people/plan/behind';
import { townOf } from '../../people/plan/kept';
import { entriesOf } from '../../yards/entry';
import { made } from '../../render/queue';
import type { Plan } from '../network/plan';
import { type Blocked, type Place, seeking } from '../parked';
import { STEP } from '../sim/cars';
import { World } from '../sim/world';
import { linesBefore } from './crossings';
import { Rounds } from './rounds';

/** The map, the ground the people walk on and the houses, as the people were given them. */
type Asked = { baked: Baked; height: HeightAt; list: readonly Outline[] };
/** Metres before a gateway where nobody parks: as deep as the widest street has its cars from the
 * front. */
const ENTRY = 9;

/** The traffic of a plan among the people of the town. */
export const peopled = (plan: Plan, asked: Asked): World => made(peopling(plan, asked));

/** The same step by step, path by path. */
export function* peopling(plan: Plan, asked: Asked): Generator<void, World> {
	const town = townOf(asked);
	const rounds = yield* Rounds.laying(plan, town.ways, town.people);
	linesBefore(plan, rounds.on);
	yield;
	const world = new World(plan, rounds);
	town.behind = behindOf(rounds.who, world.now);
	return world;
}

/** Whoever draws the people learns here who of them waits. Not in the generator above: the town stays
 * when the traffic goes, and a function made in there would keep all of the traffic for ever. */
const behindOf = (who: Rounds['who'], { late, gait, clock }: World['now']): Behind => ({
	...{ who, late, gait, step: STEP },
	second: () => clock[0]! * STEP
});

/** Every place at the kerb where neither a house, a gateway, a thing nor the way of people is. */
export const parkedIn = (...given: Parameters<typeof parking>): Place[] => made(parking(...given));

/** The same step by step, street by street. */
export function* parking(
	plan: Plan,
	on: HeightAt,
	walls: Walls,
	asked: Asked
): Generator<void, Place[]> {
	const entry = entriesOf(asked.baked.buildings?.arrays, ENTRY);
	const { floor } = townOf(asked);
	const busy = (x: number, z: number) =>
		inBox(x, z, CORE) && (floor.taken(x, z) || floor.walked(x, z));
	const used = (x: number, z: number, r: number) =>
		busy(x, z) || busy(x + r, z) || busy(x - r, z) || busy(x, z + r) || busy(x, z - r);
	const blocked: Blocked = (x, z, r) => walls.blocks(x, z, r) || entry(x, z) || used(x, z, r);
	return yield* seeking(plan, on, blocked);
}
