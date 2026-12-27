// Where somebody can stand who is put down in the city, and right in front of an open door.
import { newPose, outward, type Trip } from '../../move/ride';
import { GIRTH, TALL } from '../../move/walk';
import { stands } from '../landing';
import { type Offer, outOf } from '../offer';
import type { City, Spot } from '../spots';

/** Metres from the sill of a door at which one waits for it. */
export const WAITS = 0.75;

const pose = newPose();
const at = { x: 0, y: 0, z: 0 };
const sill = { x: 0, y: 0, z: 0 };
export const trip: Trip = { line: '', to: '', stop: '', speed: 0, doors: 0, side: 0 };

/** A place where one can stand, or null. */
export function free({ town }: City, x: number, z: number, yaw: number): Spot | null {
	const { space } = town;
	const y = space.floor(x, space.height(x, z), z);
	if (!space.free(x, y, z, GIRTH, TALL) || town.wet?.(x, y, z)) return null;
	return { x, y, z, yaw };
}

/** The place square before a door of something that stands, nearest to `from`. */
export function before(city: City, ride: Offer, time: number, from: At): Spot | null {
	const { space, wet } = city.town;
	// Whoever drives by now says nothing about later.
	space.crowded = 0;
	ride.trip(time, trip);
	let [best, least]: [Spot | null, number] = [null, Infinity];
	for (const [body, room] of ride.cabins.entries()) {
		if (!ride.pose(time, body, pose)) continue;
		for (const door of room.doors) {
			if (trip.side && door.side !== trip.side) continue;
			const turn = outOf(door);
			const [left, , ahead] = door.at;
			outward(pose, left, door.at[1], ahead, sill);
			const far = Math.hypot(sill.x - from.x, sill.z - from.z);
			if (far >= least) continue;
			const [ol, oa] = [Math.sin(turn) * WAITS, Math.cos(turn) * WAITS];
			outward(pose, left + ol, door.at[1], ahead + oa, at);
			if (!stands(at, at.y, time, { space, wet }) || space.driven(at.x, at.z)) continue;
			// One looks at the door, and a little to where it comes from.
			const yaw = Math.atan2(sill.x - at.x, -(sill.z - at.z)) + 0.4;
			[best, least] = [{ ...at, yaw }, far];
		}
	}
	return best;
}
export type At = { x: number; z: number };
