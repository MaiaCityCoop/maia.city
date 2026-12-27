// The life of the yards, joined to the crowd of the streets: the same bodies, the same draw calls.
// A door to the stair for every yard, whoever goes out through it to the street and comes home
// again, whoever stays there for a while, and the light on the stairs (light.ts).
import { type House, readHouses } from '../../facades/houses';
import type { Kit } from '../../parts';
import type { Thing } from '../../people/catalog';
import { crowdAt, type Person, SCENES, someone } from '../../people/crowd';
import type { Floor } from '../../people/floor';
import type { Ways } from '../../people/loops';
import { chance, gateAt, type WayIn, waysIn, yardsIn } from '../plan';
import { catsOn } from './cats';
import { clearIn } from './clear';
import { type Door, doorsOf } from './doors';
import { errand, SIDE } from './errands';
import { onBalconies, staying } from './folk';
import { paneOf } from './light';

export type Life = { people: Person[]; things: Thing[]; doors: Door[] };
type Land = Pick<Kit, 'baked' | 'height' | 'walls'>;

/** In the old town nearly every yard has somebody who goes in and out, farther out one in five. */
const OUT = { near: 0.84, far: 0.2, old: 900 } as const;

const QUARTERS = Array.from({ length: 96 }, (_, i) => i / 4);
const busy = QUARTERS.map((hour) => {
	const crowd = crowdAt({ hour, season: 'summer', rain: 0, snowfall: 0 });
	return crowd[SCENES.indexOf('yard')]!;
});
/** How many are out in the yards at most while this gate is shut: nobody walks through a gate. */
const busiestShut = (way: WayIn) =>
	QUARTERS.reduce((most, h, i) => (gateAt(way, h) < 1 ? Math.max(most, busy[i]!) : most), 0);

/** Whoever goes out and in: mostly one, some with a bag for the bins, some two together. */
function residents(door: Door, loop: Person['loop'], long: number): Person[] {
	const { way } = door;
	const start = long * chance(way, 41);
	const rank = Math.max(0.07 + 0.9 * chance(way, 42), busiestShut(way) + 0.01);
	const lot = chance(way, 43);
	const one = (n: number, more: Partial<Person>) =>
		someone(60_000_000 + way.id * 8 + n, {
			...{ loop, start, side: SIDE, place: 'yard', rank },
			...more
		});
	if (lot < 0.3) return [one(0, { arms: 'carry' })];
	if (lot < 0.42) return [one(0, {}), one(1, { kind: 'child', start: start - 0.8 })];
	// Now and then a second one is out while the first is up in the house.
	if (lot < 0.62) return [one(0, {}), one(2, { start: start + long * 0.45, rank: rank ** 0.5 })];
	return [one(0, {})];
}

/** Puts the yards' people on the city's walks, and says what else belongs to them. */
export function yardLife(
	{ baked, height, walls }: Land,
	ways: Ways,
	floor?: Floor,
	houses: readonly House[] = readHouses(baked.buildings.arrays)
): Life {
	const { arrays } = baked.buildings;
	const [all, yards] = [waysIn(arrays, height), yardsIn(arrays)];
	const life: Life = { people: [], things: [], doors: [] };
	if (!all.length) return life;
	const clear = clearIn(baked, walls, floor);
	const lively = all.filter(
		(way) =>
			gateAt(way, 12) > 0 &&
			chance(way, 40) < (Math.hypot(...way.to) < OUT.old ? OUT.near : OUT.far)
	);
	life.doors = doorsOf(houses, lively, yards, (x, z) => clear(x, z, 0.4), height);
	for (const door of life.doors) {
		const lap = errand(ways, door, clear, height);
		const people = residents(door, lap.loop, lap.loop.count * lap.loop.step);
		life.people.push(...people, ...staying(door, { clear, height }, ways));
		life.things.push(paneOf(door, height, lap, people[0]!));
	}
	life.people.push(...onBalconies(houses, height));
	life.things.push(...catsOn(baked, height));
	return life;
}
