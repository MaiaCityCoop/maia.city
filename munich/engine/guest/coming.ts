// What somebody at a stop looks out for: the next tram, bus or train that comes towards them.
import { lends } from '../move/lent';
import { newPose, newTrip } from '../move/ride';
import type { Offer } from './offer';
import type { Town } from './travel';

/** How it is called at the stop; the same words as in ui/move/words.ts. */
const NAMES: Record<string, string> = { tram: 'Tram ', bus: 'Bus ', ubahn: '', sbahn: '' };
/** Metres within which it is looked for, and those before which it is as good as there. */
const FAR = 700;
const HERE = 25;

type Place = { x: number; y: number; z: number };
const list: Offer[] = [];
lends(() => (list.length = 0));
const pose = newPose();
const trip = newTrip();

/** What comes to this place, in plain words, or '' while nothing is in sight of the timetable. */
export function coming({ offers }: Pick<Town, 'offers'>, at: Place, time: number): string {
	let [says, least] = ['', Infinity];
	for (const offer of offers) {
		const n = offer.near(time, at.x, at.y, at.z, FAR, list);
		for (const ride of list.slice(0, n)) {
			const name = NAMES[ride.kind];
			if (name === undefined || !ride.pose(time, 0, pose)) continue;
			const [dx, dz] = [at.x - pose.x, at.z - pose.z];
			const far = Math.hypot(dx, dz);
			// What has passed one drives away, and what crosses goes elsewhere.
			if (far >= least || (far > HERE && dx * pose.fx + dz * pose.fz < far * 0.7)) continue;
			ride.trip(time, trip);
			if (!trip.line || !trip.to) continue;
			least = far;
			// In steps, or the line would never stand still long enough to be read.
			const step = far < 100 ? 10 : 50;
			const where = far < HERE ? 'is here' : `is ${Math.round(far / step) * step} m away`;
			says = `${name}${trip.line} to ${trip.to} ${where}`;
		}
	}
	return says;
}
