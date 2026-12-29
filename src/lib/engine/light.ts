// The light of a film's moment: what its programs set of the sun, the sky and the world's look.
// What they do not is the world's.
import type { WorldData } from './scene';

/** At one moment, flat: 'sun.height', 'sky.strength', 'look.rim'. */
export type LightNow = Record<string, number>;

/** The world's light and its look's settings, with what the film says now. */
export function litBy(
	{ sun, sky }: Pick<WorldData, 'sun' | 'sky'>,
	look: Record<string, number>,
	now: LightNow
) {
	const all = { sun: { ...sun }, sky: { ...sky }, look: { ...look } };
	for (const [path, n] of Object.entries(now)) {
		const [of, name] = path.split('.') as [keyof typeof all, string];
		const into = all[of] as Record<string, number>;
		if (!(name in into)) throw new Error(`The film sets ${path}, which is not there to be set`);
		into[name] = n;
	}
	return all;
}
