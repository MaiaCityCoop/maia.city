// Whoever stands before an open door looks into the room behind it: finds that tram or bus, and
// tells the traffic whose side has a hole now, so that its own painted doors are left out there.
import { ajar } from '../../traffic/look/beside';
import { lends } from '../lent';
import { inward, newPose, newTrip, type Ride, type Rides } from '../ride';

/** Metres from the eye to a door that is worth a look inside. */
const NEAR = 13;
export type Before = { ride: Ride; body: number };

const found: Ride[] = [];
const pose = newPose();
const trip = newTrip();
const at = { x: 0, y: 0, z: 0 };
const best: { ride: Ride | null; body: number } = { ride: null, body: 0 };
lends(() => {
	best.ride = null;
	found.length = 0;
});

/** The nearest tram or bus of the street with an open door on the side one stands. */
export function openBefore(
	rides: readonly Rides[] | undefined,
	now: number,
	eye: { x: number; y: number; z: number }
): Before | null {
	best.ride = null;
	let least = NEAR;
	for (const list of rides ?? []) {
		const n = list.near(now, eye.x, eye.y, eye.z, NEAR, found);
		for (let i = 0; i < n; i++) {
			const ride = found[i]!;
			if (ride.kind !== 'tram' && ride.kind !== 'bus') continue;
			ride.trip(now, trip);
			if (trip.doors < 0.02) continue;
			for (let body = 0; body < ride.cabins.length; body++) {
				if (!ride.pose(now, body, pose)) continue;
				inward(pose, eye.x, eye.y, eye.z, at);
				for (const door of ride.cabins[body]!.doors) {
					const far = Math.hypot(at.x - door.at[0], at.z - door.at[2]);
					if (at.x * door.side < 0 || far >= least || at.y > 4) continue;
					least = far;
					best.ride = ride;
					best.body = body;
				}
			}
		}
	}
	return best.ride && (best as Before);
}

/** Leaves word for the traffic: `shown` has a bit for every body whose room is drawn. */
export function tellTraffic(id: string, shown: number, open: number): void {
	const number = Number(id.slice(id.indexOf('-') + 1));
	const on = shown && open > 0.02;
	ajar.tram = on && id.startsWith('tram-') ? number : -1;
	ajar.bus = on && id.startsWith('bus-') ? number : -1;
	ajar.bodies = shown;
	ajar.open = open;
}
