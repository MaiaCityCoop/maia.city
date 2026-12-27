// Houses of the map that are not drawn, and what stops somebody there. Some are not there at all: the
// place that stands in for them has nothing on that spot, or bodies of its own. Others are a
// landmark, whose model has its own shape: before it the map's outline would be an invisible wall.
// Whoever takes a house out of the picture has to name it here or bring what stands there instead;
// munich/gates/solid-plain.test.ts looks.
import type { Outline } from '../../city/outlines';
import type { Body } from '../body';
import { HUTS } from '../lake/seehaus/site';
import { MODELS } from '../landmarks/models';
import { bodiesOf, middleOf, replaced } from '../landmarks/replaced';
import { bodiesHere } from '../places/replaced';
import { wiesnBodies } from '../wiesn/seam';
import { HALL, toCity } from '../wiesn/site';

/** The lawn before the Propylaeen, where the map has a stage 3.5 m high for a house. */
const STAGE = [-815, -958] as const;
/** The hall behind the Bavaria is a house of the map still; the statue has a block of its own. */
const BEHIND = toCity(HALL.a, 0);

/** Landmarks whose shape has openings through which somebody could get into the hollow model, by arcades
 * and between columns: there the map's outline still stands, but so many metres within its walls. */
const OPEN = new Set([
	...['Neues Rathaus', 'Heiliggeistkirche', 'Rondell Nord', 'Rondell Süd', 'Haus am Karlstor'],
	...['Oberpollinger', 'St. Paul', 'Residenz Westfront', 'Ludwigskirche'],
	...['Universität', 'Glyptothek', 'Regierung von Oberbayern']
]);
const BEHIND_THEM = 1.2;
/** Landmarks with a room one may enter: the room counts on the outline round it. */
const ROOMS = new Set([
	...['Frauenkirche', 'Asamkirche', 'Theatinerkirche', 'Alter Peter', 'Sankt Michael']
]);

const near = ([x, z]: readonly [number, number], o: Outline, r: number): boolean => {
	// Most of the city is far away: one corner tells, before a middle is reckoned.
	if (Math.abs(o.ring[0]![0] - x) > r + 100 || Math.abs(o.ring[0]![1] - z) > r + 100) return false;
	const [a, b] = middleOf(o.ring);
	return Math.hypot(a - x, b - z) < r;
};
/** The few houses that are not drawn as the map has them. */
const few = (list: readonly Outline[]): Outline[] => {
	const gone = replaced(list);
	return list.filter(({ i }) => gone.has(i));
};

/** The numbers of the houses that stop nobody: huts and carousel of the garden at the Chinese Tower,
 * the huts at the Seehaus, which has stalls with bodies of their own, halls of old fairs on the
 * Theresienwiese, the block under the Bavaria, the stage. */
export function unbuilt(list: readonly Outline[]): Set<number> {
	const [gone, some] = [bodiesHere(list), few(list)];
	const fair = wiesnBodies(some);
	for (const o of some) if (fair.has(o.i) ? !near(BEHIND, o, 6) : near(STAGE, o, 3)) gone.add(o.i);
	for (const o of list) if (HUTS.some(({ x, z }) => near([x, z], o, 4))) gone.add(o.i);
	return gone;
}

/** The landmarks whose own shape takes the place of the map's outline, by the number of each house. */
export function modelled(list: readonly Outline[]): Map<number, NonNullable<Body['until']>> {
	const some = few(list);
	return new Map(
		MODELS.filter(({ name }) => !ROOMS.has(name)).flatMap(({ name }) => {
			const until = { name, loose: OPEN.has(name) ? BEHIND_THEM : Infinity };
			return bodiesOf(name, some).map(({ i }) => [i, until] as const);
		})
	);
}
