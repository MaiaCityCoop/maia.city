// Houses of the map that are not drawn, and what stops somebody there: the place that stands in for
// them has nothing on that spot, or bodies of its own.
// Whoever takes a house out of the picture has to name it here or bring what stands there instead;
// munich/gates/solid-plain.test.ts looks.
import type { Outline } from '../../city/outlines';
import { middleOf, replaced } from '../landmarks/replaced';
import { bodiesHere } from '../places/replaced';
import { wiesnBodies } from '../wiesn/seam';
import { HALL, toCity } from '../wiesn/site';

/** The lawn before the Propylaeen, where the map has a stage 3.5 m high for a house. */
const STAGE = [-815, -958] as const;
/** The hall behind the Bavaria is a house of the map still; the statue has a block of its own. */
const BEHIND = toCity(HALL.a, 0);

const near = ([x, z]: readonly [number, number], o: Outline, r: number): boolean => {
	const [a, b] = middleOf(o.ring);
	return Math.hypot(a - x, b - z) < r;
};
/** The few houses that are not drawn as the map has them. */
const few = (list: readonly Outline[]): Outline[] => {
	const gone = replaced(list);
	return list.filter(({ i }) => gone.has(i));
};

/** The numbers of the houses that stop nobody: huts and carousel of the garden at the Chinese Tower,
 * halls of old fairs on the Theresienwiese, the block under the Bavaria, the stage. */
export function unbuilt(list: readonly Outline[]): Set<number> {
	const [gone, some] = [bodiesHere(list), few(list)];
	const fair = wiesnBodies(some);
	for (const o of some) if (fair.has(o.i) ? !near(BEHIND, o, 6) : near(STAGE, o, 3)) gone.add(o.i);
	return gone;
}
