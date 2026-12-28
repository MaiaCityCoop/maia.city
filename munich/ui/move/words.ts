// Where one can ask to be taken, in the words of the menu. What the key says lies in a file of its own
// (said.ts): that is there with the first picture, long before anybody knows what there is to ride.
import { WISHES, type Wanted } from '../../engine/guest/spots';

export { idle, taps, type Told, words } from './said';

/** Where one can ask to be taken. */
const PLACES: Record<Wanted, string> = {
	tram: 'a tram',
	bus: 'a bus',
	train: 'a train',
	lift: 'a car or taxi',
	bicycle: 'a bicycle',
	boat: 'a boat',
	wave: 'the wave',
	swim: 'a swim',
	yard: 'a back yard',
	match: 'the football ground',
	tent: 'an Oktoberfest tent',
	fair: 'an Oktoberfest ride'
};
/** What one reads when there is no such thing to be taken to. */
export const NONE = Object.fromEntries(
	WISHES.map((wish) => [wish, `There is no way to ${PLACES[wish]} right now. Try again soon`])
) as Record<Wanted, string>;
export const RIDES = WISHES.map((wish) => ({ wish, label: PLACES[wish] }));
