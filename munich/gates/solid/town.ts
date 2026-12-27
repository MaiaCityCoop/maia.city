// The whole city as somebody on foot meets it, without a browser: put together by the city's own
// opening, so nothing stands here that does not stand there. Every list of munich/gates/solid and
// every gate that asks for a full Space starts from this.
import { Walls } from '../../city/outlines';
import { heightField, type HeightMeta } from '../../city/height';
import { openWalk } from '../../engine/isar/north/opened';
import { openPassages } from '../../engine/landmarks/passages';
import { Space } from '../../engine/move/space';
import { fetchMap, landOf, shadesOf } from '../../engine/opening';
import { bodiesOf } from '../../engine/solid/register';
import { around, type Named } from '../../engine/body';
import { townOf } from '../../engine/people/plan/kept';
import { parkedIn, peopled } from '../../engine/traffic/folk/town';
import { buildPlan } from '../../engine/traffic/network/plan';
import { readOutlines } from '../../city/outlines';
import { asset } from '../read';
import { once } from '../standing/town';

const file = (name: string) => new URL(`../../assets/${name}.bin`, import.meta.url).href;

/** The map with everything taken out that a place plants itself. */
export const baked = await fetchMap(
	{
		ground: file('ground'),
		buildings: file('buildings'),
		props: file('props'),
		streets: file('streets'),
		lines: file('lines'),
		water: file('water')
	},
	true
);
export const walls = new Walls(readOutlines(baked.buildings.arrays));
openPassages(walls.list);

/** The ground one stands on, bridges and hills included. */
export const height = (() => {
	const { meta, arrays } = asset<HeightMeta>('terrain');
	const land = landOf(heightField(meta, arrays.cm as Int16Array), true);
	const steps = openWalk(land, baked, walls.list, shadesOf(baked));
	while (!steps.next().done);
	return land;
})();

const ground = { height, list: walls.list, baked };
export const town = once(() => townOf(ground));
/** Every fixed thing of the city, with the middle and the reach of each. */
export const bodies = once(() =>
	bodiesOf(ground).map((body) => ({ body, ...around(body) }) satisfies Near)
);
export type Near = { body: Named; x: number; z: number; r: number };
/** What the walker asks. */
export const space = once(
	() =>
		new Space(
			height,
			walls.list,
			baked,
			bodies().map((b) => b.body)
		)
);

/** The streets with everybody who drives there, as traffic/index.ts lays them. */
export const plan = once(() => buildPlan(baked, height, (x, z, r) => walls.blocks(x, z, r)));
export const parked = once(() => parkedIn(plan(), height, walls, ground));
export const driven = once(() => peopled(plan(), ground));
