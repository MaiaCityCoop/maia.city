// "Take me to a tram": the one zoom goes up over the city and comes down again where something can
// be ridden. Whatever one was in or on is left as if one had got out.
import { glide, type Mover, release, stand, type Town as Streets } from '../move/mover';
import type { Guests } from '.';
import { type City, type Spot, spotFor, type Wanted } from './spots';
import { SAYS } from './swim/words';
import { FairRides } from '../wiesn/ride';

/** Metres over the place from which one comes down, and seconds that takes. */
const HIGH = 120;
const FALLS = 2.6;

export type Whoever = {
	mover: Mover;
	town: Streets;
	guests: Guests;
	racks?: City['racks'];
	trains?: City['trains'];
};

/** What this city has to ride for whoever asks. */
export const sights = ({ guests, racks, trains, town }: Whoever): City => ({
	...{ town: guests.town, lifts: guests.lifts, world: guests.lifts?.world, hire: guests.hire },
	...{ surfing: guests.wave?.surfing, racks: racks?.count ? racks : undefined, trains },
	waters: guests.swim?.waters,
	fair: town.rides.find((r) => r instanceof FairRides) as City['fair']
});

/** Lets go of everything, and goes there. False when there is nothing of the kind, or no way out. */
export function takeTo(who: Whoever, wish: Wanted, time: number): Spot | null {
	const { mover: m, guests, town } = who;
	const { traveller: t } = guests;
	const spot = spotFor(wish, sights(who), { x: m.cam.x, z: m.cam.z }, time);
	if (!spot) return null;
	if (guests.wave?.on) guests.wave.drops();
	if (guests.lifts) guests.lifts.cars = wish === 'lift';
	guests.swim?.leaves(town);
	t.on?.ride.tell?.('out', time);
	if (t.hand >= 0) guests.town.hail?.rest(time);
	Object.assign(t, { on: null, hand: -1, led: null, asked: false });
	t.say.does = '';
	if (m.way !== 'foot') release(m, town);
	const ground = town.space.height(spot.x, spot.z);
	const under = spot.y < ground - 2;
	Object.assign(m.cam, { x: spot.x, y: (under ? spot.y + 1 : ground) + (under ? 0 : HIGH) });
	Object.assign(m.cam, { z: spot.z, yaw: spot.yaw, pitch: under ? -0.4 : -1.5, roll: 0 });
	glide(m, under ? 0.8 : FALLS);
	stand(m, spot.x, spot.y, spot.z, spot.yaw);
	m.lift = m.rise = 0;
	if (wish === 'swim') guests.swim!.tell(SAYS.into, time + FALLS - 1);
	return spot;
}
