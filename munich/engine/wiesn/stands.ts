// Whether the fair stands right now, for whoever has to know it without having it: in a city that
// streams the fair comes long after the page has asked what there is to ride (engine/places/afar).
import type { Kit } from '../parts';
import { onField } from './layout';
import { FairRides } from './ride';

const now = new Set<object>();
export const stands = {
	/** Somebody has put it up, or takes it down. */
	up: (who: object, there: boolean): void => void (there ? now.add(who) : now.delete(who)),
	get fair(): boolean {
		return now.size > 0;
	}
};

const rides = new WeakMap<object, FairRides>();
/** The one offer of all its rides for a city: known from the beginning, and empty until it stands. */
export function ridesOf({ height }: Pick<Kit, 'height'>): FairRides {
	const own = rides.get(height) ?? new FairRides(onField(height), () => stands.fair);
	rides.set(height, own);
	return own;
}
