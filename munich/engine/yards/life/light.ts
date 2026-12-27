// The light on the stairs of a yard's house. Whoever comes home presses the button, and it burns
// for three minutes: one sees it in the pane of the back door. Its seconds follow from the lap of
// whoever lives there (errands.ts), so the light and the person always agree.
import { type Thing, thing } from '../../people/catalog';
import type { Person } from '../../people/crowd';
import type { Kit } from '../../parts';
import type { Door } from './doors';
import type { Errand } from './errands';

/** Seconds the light burns. */
export const BURNS = 180;
/** Numbers a thing's second colour can hold beside each other: the second of a round at which
 * somebody comes home, and how many seconds a round has. */
export const ROUND = 1024;

/** The second of each round at which this person is at home again, and the round's seconds. */
export function homeEvery({ loop, home }: Errand, { start }: Pick<Person, 'start'>) {
	const long = loop.count * loop.step;
	const every = Math.round(long / loop.pace);
	return { every, at: ((((home - start) % long) + long) % long) / loop.pace };
}

/** How bright the stairs are at a second, 0 or 1; the shader has the same sum. */
export const burnsAt = (e: Errand, p: Pick<Person, 'start'>, time: number): boolean => {
	const { every, at } = homeEvery(e, p);
	return (((time - at) % every) + every) % every < BURNS;
};

/** The pane of a door; it stays dark at an hour at which nobody who lives there is out. */
export function paneOf(door: Door, height: Kit['height'], e: Errand, who: Person): Thing {
	const { at, out, sill } = door;
	const [x, z] = [at[0] + out[0] * 0.112, at[1] + out[1] * 0.112];
	const look = { y: sill - height(x, z), heading: Math.atan2(out[0], -out[1]) };
	const { every, at: home } = homeEvery(e, who);
	return thing('stair', x, z, { ...look, trim: Math.round(home) + every * ROUND, extra: who.rank });
}
