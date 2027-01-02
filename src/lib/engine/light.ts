// The light of a film's moment: what its programs set of the sun, the sky and the world's look.
// What they do not is the world's.
import type { Day, WorldData } from './scene';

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

/** What a world's day says at an hour: each setting between the hours before and after that say it. */
export function lightAt(day: Day | undefined, hour: number): LightNow {
	const said = new Map<string, { at: number; to: number }[]>();
	for (const { at, light } of [...(day?.keys ?? [])].sort((a, b) => a.at - b.at))
		for (const [of, all] of Object.entries(light))
			for (const [name, to] of Object.entries(all as Record<string, number>))
				said.set(`${of}.${name}`, [...(said.get(`${of}.${name}`) ?? []), { at, to }]);
	const now = hour % 24;
	return Object.fromEntries(
		[...said].map(([path, keys]) => {
			const last = keys[keys.length - 1];
			const before = keys.findLast((k) => k.at <= now) ?? { ...last, at: last.at - 24 };
			const after = keys.find((k) => k.at > now) ?? { ...keys[0], at: keys[0].at + 24 };
			const t = (now - before.at) / (after.at - before.at);
			return [path, before.to + (after.to - before.to) * t];
		})
	);
}
