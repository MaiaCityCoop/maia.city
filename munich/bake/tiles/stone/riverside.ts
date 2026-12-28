// The bridges and the buildings by the water, as the whole city moulds them (engine/riverside): the
// land is bare under a bridge, and the river says how high its arches may spring.
import type { Pt } from '../../../city/geo';
import type { Body } from '../../../engine/body';
import { mouldsOf, shapeOf } from '../../../engine/landmarks/bodies';
import { bodiesOfMould, type Mould } from '../../../engine/mould';
import { BRIDGES } from '../../../engine/riverside/bridges';
import { bridgeMoulds } from '../../../engine/riverside/bridges/bodies';
import { mould, siteOf } from '../../../engine/riverside/bridges/raise';
import { bareOf, deckOf } from '../../../engine/riverside/decks';
import { HOUSES } from '../../../engine/riverside/houses';
import { answers } from '../../../engine/water/answer';
import { answer } from '../../../engine/water/surface';
import { calm } from '../../../engine/water/tide';
import { wakes } from '../../../engine/water/wakes';
import { type Whole, wholeCity } from '../ground/city';
import { wholeWater } from '../water';
import type { Block } from '.';

/** Moulds something while the river of the whole map answers whoever asks. */
export function wet(whole: Whole): <T>(make: () => T) => T {
	const river = answers(wholeWater(whole), calm(), wakes);
	return (make) => {
		answer(river);
		try {
			return make();
		} finally {
			answer(null);
		}
	};
}

/** The bodies of some moulds, by their names. */
export const cutOf = (moulds: readonly Mould[], whole: Whole): ReadonlyMap<string, Body[]> =>
	new Map(moulds.map((it) => [it.name, bodiesOfMould(it, whole.height)]));

export function riverside(whole: Whole = wholeCity()): Block[] {
	const [river, land] = [wet(whole), bareOf(whole.height)];
	const moulds = river(() => bridgeMoulds(land));
	const bridges = BRIDGES.map((bridge): Block => {
		const { name } = bridge;
		const { from, to, wide } = deckOf(name);
		const at: Pt = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const own = moulds.filter((it) => it.name === name || it.name === `${name}, below`);
		return {
			...{ name, at, reach: Math.hypot(to[0] - from[0], to[1] - from[1], wide) / 2 },
			shape: (detail) => river(() => mould(bridge, siteOf(bridge, land), detail)),
			bodies: () => river(() => cutOf(own, whole))
		};
	});
	const houses = HOUSES.map((house): Block => {
		const { name, at, reach, near } = house;
		return {
			...{ name, at: [at[0], at[1]], reach, near },
			shape: (detail) => river(() => shapeOf(house, detail, land)),
			bodies: () => river(() => cutOf(mouldsOf([house], land), whole))
		};
	});
	return [...bridges, ...houses];
}
