// Who else is on board of a tram, for whoever gets on (aboard.ts), without naming them: with their
// faces, clothes and hair they are 150 kB of script, and whoever walks through the first picture
// (engine/stream/early) gets into nothing yet. They say here who sits where (fellows.ts).
import type { makeWay as Way, taken as Taken } from './fellows';

type Fellows = { taken: typeof Taken; makeWay: typeof Way };
let all: Fellows | undefined;

export const seated = (fellows: Fellows): void => {
	all = fellows;
};
/** Whoever rides has to have them among their imports, as every guest has (guest/travel.ts). */
export function fellows(): Fellows {
	if (!all) throw new Error('nobody knows who sits here: import engine/move/fellows.ts');
	return all;
}
