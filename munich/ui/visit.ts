// Whoever moves through a city, and since when: made once for each city, and found again by whoever
// comes back to it. Making it is seconds of work, so it comes in pieces while the picture goes on.
import type { City } from '../engine/city';
import type { Spot } from '../engine/guest/spots';
import { Moving } from '../engine/move';
import { stand } from '../engine/move/mover';
import { opening } from '../engine/move/opened';
import { made } from '../engine/render/queue';
import { goesOn, type Walker } from '../engine/stream/early/walker';
import { type View, WALK } from '../engine/zoom';
import { START } from './controls';
import type { At } from './travel';

/**
 * Whoever has moved here before is still where they were, and the clock has gone on. `home` is where
 * the city was built around, if it is a small one.
 */
export type Visit = { moving: Moving; time: number; waits?: Spot | null; home: At };
const known = new WeakMap<City, Visit>();
/** Milliseconds of a picture that may go into it while nobody moves (render/arrival.ts, `stirs`). */
const SHARE = 100;

export function* visiting(city: City, view: View): Generator<void, Visit> {
	const before = known.get(city);
	if (before) return before;
	const moving = new Moving(city, view, yield* opening(city, view));
	// Until somebody walks in it, nothing of it belongs in the picture (explore.ts shows it).
	moving.object.visible = false;
	// Whoever a link sends straight into the street stands on it, however high it lies there.
	const { mover, town } = moving;
	const { x, z, yaw, tilt } = view;
	if (view.zoom < WALK) stand(mover, x, town.space.height(x, z), z, yaw, tilt);
	const visit = { moving, time: START, home: city.begins ?? { x, z } };
	known.set(city, visit);
	return visit;
}

/** At once, for whoever comes to the free city from somewhere else. */
export const visitTo = (city: City, view: View): Visit => made(visiting(city, view));

/** Makes whoever moves here while somebody still walks with the walker of the first picture, and only
 * then does the one hand over to the other. */
export async function readies(city: City, view: View): Promise<void> {
	const { arrival } = city;
	arrival.begin(SHARE);
	try {
		await arrival.turn(() => visiting(city, view));
	} finally {
		arrival.end();
	}
}

/** Whoever walked while the city was being built goes on in it, in the middle of their step. */
export function follows(city: City, walker: Walker, time: number): Visit {
	const visit = visitTo(city, walker.mover.view);
	goesOn(visit.moving.mover, walker.mover);
	visit.time = time;
	return visit;
}
