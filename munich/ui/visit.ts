// Whoever moves through a city, and since when: made once for each city, and found again by whoever
// comes back to it. Making it is seconds of work, so it comes in pieces while the picture goes on.
import type { City } from '../engine/city';
import type { Spot } from '../engine/guest/spots';
import { Moving } from '../engine/move';
import { stand } from '../engine/move/mover';
import { opening } from '../engine/move/opened';
import { made } from '../engine/render/queue';
import { type View, WALK } from '../engine/zoom';
import type { At } from './travel';

/**
 * Whoever has moved here before is still where they were, and the clock has gone on. It starts
 * after the seconds a film shows: what somebody does in the road must never get into a film.
 * `home` is where the page opened: a small city is built around it.
 */
export type Visit = { moving: Moving; time: number; waits?: Spot | null; home: At };
const known = new WeakMap<City, Visit>();
const START = 1200;
/** Milliseconds of a picture that may go into it: nothing else is left to do, but the city stands
 * already and should not halt. */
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
	const visit = { moving, time: START, home: { x, z } };
	known.set(city, visit);
	return visit;
}

/** At once, for whoever comes to the free city from somewhere else. */
export const visitTo = (city: City, view: View): Visit => made(visiting(city, view));

/** Whoever moves here is made while the city is still being drawn: it stands and lives, the picture
 * goes on between the pieces, and only then does it hand over to the one who walks in it. */
export async function readies(city: City, view: View): Promise<void> {
	const { arrival } = city;
	arrival.begin(SHARE);
	try {
		await arrival.turn(() => visiting(city, view));
	} finally {
		arrival.end();
	}
}
