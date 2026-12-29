// The light of a film: a key may set the sun, the sky and any setting of the look. Between two keys
// that name the same thing it goes from one to the other; what no key names is the world's.
import type { Key } from './film';
import { type Clips, type Placed, placed } from './places';
import type { WorldData } from './scene';

type Sun = WorldData['sun'];
export type Light = {
	sun?: Partial<Sun>;
	sky?: { strength?: number };
	look?: Record<string, number>;
};
/** Light in a lane of its own. While it lasts it is what it sets, whatever the shots say; with
 * `until` it goes there from the beginning to the end. */
export type LightClip = Placed & {
	id: string;
	title: string;
	seconds: number;
	light: Light;
	until?: Light;
};
/** At one moment, flat: 'sun.height', 'sky.strength', 'look.rim'. */
export type LightNow = Record<string, number>;

const flat = (light: Light = {}): [string, number][] =>
	Object.entries(light).flatMap(([of, all]) =>
		Object.entries(all).map(([name, n]): [string, number] => [`${of}.${name}`, n])
	);
const soft = (t: number) => t * t * (3 - 2 * t);

export function lightAt(keys: readonly Pick<Key, 't' | 'light'>[], t: number): LightNow {
	const said = new Map<string, [number, number][]>();
	for (const k of keys)
		for (const [name, n] of flat(k.light)) said.set(name, [...(said.get(name) ?? []), [k.t, n]]);
	return Object.fromEntries(
		[...said].map(([name, all]) => {
			const next = all.findIndex(([at]) => at >= t);
			if (next <= 0) return [name, (all[next] ?? all[all.length - 1])[1]];
			const [[a, was], [b, will]] = [all[next - 1], all[next]];
			return [name, was + (will - was) * soft((t - a) / (b - a))];
		})
	);
}

/** What the light clips set at a second of the film; the later in the list wins. */
export function litOver(film: Clips & { lights?: LightClip[] }, second: number): LightNow {
	const now = placed(film, film.lights).filter((c) => c.at <= second && second < c.at + c.seconds);
	return Object.assign(
		{},
		...now.map((c) => {
			const keys = [
				{ t: 0, light: c.light },
				...(c.until ? [{ t: c.seconds, light: c.until }] : [])
			];
			return lightAt(keys, second - c.at);
		})
	);
}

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
