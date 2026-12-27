// The people of the southern Isar walk, put together as engine/isar/index.ts does it, without what
// needs a graphics card. Swimmers and those who drift are left to the gates of the river.
import type { HeightAt } from '../../city/height';
import { Floor } from '../../engine/isar/floor';
import { guests } from '../../engine/isar/folk/cast';
import { passing } from '../../engine/isar/folk/passing';
import { roundsOf, standsBy } from '../../engine/isar/folk/rounds';
import { campsOf, type Site, thingsOn } from '../../engine/isar/lawn/plan';
import { rails } from '../../engine/isar/lawn/rails';
import { floodWall } from '../../engine/isar/lawn/wall';
import { shoreNow } from '../../engine/isar/shore';
import { trunksOf } from '../../engine/isar/trunks';
import { Near, waysOf } from '../../engine/isar/ways';
import { bridged, onDeck } from '../../engine/riverside/decks';
import { Sheet } from '../../engine/water/sheet';
import { asset } from '../read';
import { baked, height } from './town';

export function south() {
	const water = asset<ConstructorParameters<typeof Sheet>[0]>('water');
	new Sheet(water.meta, water.arrays, height);
	const { sheet, rims } = shoreNow()!;
	const floor = new Floor(baked.ground.arrays, height);
	floor.sheet = sheet;
	const ways = waysOf(baked.streets);
	const trunk = trunksOf(baked.props.arrays);
	const site: Site = { floor, rims, near: new Near(ways), ways, trunk };
	const camps = campsOf(site);
	const lying = [...thingsOn(site, camps), ...rails(site)];
	const things = [...lying, ...floodWall(site, lying)];
	const over = bridged(height);
	const on: HeightAt = (x, z) => (onDeck(x, z) ? over(x, z) : floor.at(x, z));
	const rounds = roundsOf(site, on, standsBy(things, baked.props.arrays));
	const all = [...passing(rounds.loops), ...guests(site, camps, [])];
	return { name: 'the Isar walk, south', people: all.map((g) => g.person), ways: rounds, on };
}
