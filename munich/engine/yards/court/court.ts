// One yard, finished: its floor, what stands in it, what grows there, and its lamps. No renderer
// is needed, so a gate can furnish every yard of the city and ask whether one can still walk it.
import type { HeightAt } from '../../../city/height';
import { KINDS } from '../../ground/kinds';
import type { Seat } from '../life/guests';
import { tread } from '../life/tread';
import { floorOf, laid, standing } from './floor';
import { furnish } from './furnish';
import { type Pile, pileOf } from './heap';
import { type Mix, mixOf } from './mix';
import type { Region } from './region';
import { type Known, type LampAt, type Rect, Site } from './site';
import { dressWalls } from './walls';

export type Court = {
	region: Region;
	mix: Mix;
	floor: Pile;
	solid: Pile;
	leaves: Pile;
	rects: Rect[];
	lamps: LampAt[];
	seats: Seat[];
	/** Tables, tubs and washing of the warm months, and what is left out in winter. */
	warm: { solid: Pile; leaves: Pile };
	cold: { solid: Pile; rects: Rect[]; seats: Seat[] };
};

const NAMES = KINDS.map((k) => k.name);

/** Furnishes a yard in pieces: at every `yield` a running picture may draw a frame. */
export function* courtOf(region: Region, known: Known, height: HeightAt): Generator<void, Court> {
	tread(region);
	const mix = mixOf(region);
	const on = laid(region, NAMES);
	const site = new Site(region, mix, known, standing(region, on, height));
	yield* dressWalls(site);
	yield;
	yield* furnish(site);
	yield;
	const floor = floorOf({ r: region, mix, on, height, things: site.rects });
	yield;
	const [solid, leaves] = [pileOf(site.solid), site.leaves.pile()];
	return {
		region,
		mix,
		floor,
		solid,
		leaves,
		rects: site.rects,
		lamps: site.lamps,
		seats: site.seats,
		warm: { solid: pileOf(site.warm.solid), leaves: site.warm.leaves.pile() },
		cold: { ...site.cold, solid: pileOf(site.cold.solid) }
	};
}

/** Does all pieces of some work at once. */
export function drain<T>(work: Generator<unknown, T>): T {
	for (;;) {
		const { done, value } = work.next();
		if (done) return value as T;
	}
}
