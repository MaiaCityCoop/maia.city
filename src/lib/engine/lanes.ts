// A film as an editor shows it: what lies in which lane, from which of its seconds on. All of it is
// read out of the document; a lane has nothing that the film does not say.
import type { FilmData } from './film';
import type { Light, LightClip } from './light';
import { startsOf, linesOf, type Placed, placed } from './places';

/** One thing in a lane, in seconds of the film. `goes`: what it moves with, null if it stands by
 * itself; a shot has none, it is what the others go with. */
export type Clip = {
	id: string;
	at: number;
	seconds: number;
	text: string;
	color?: string;
	goes?: string | null;
};
/** `kind` is how it looks: every light has a lane, and all of them look alike. */
export type Lane = { id: string; kind: string; name: string; clips: Clip[]; empty: string };
/** Which light a setting of the look belongs to, by the setting's name. */
export type Lights = Record<string, string>;

/** What belongs to no light by itself: contrast, exposure and the like. */
const REST = 'Light';

const short = (n: number) => String(Math.round(n * 100) / 100);

/** Neighbours that say the same are one: a scene's light goes on through its cuts. */
function joined(clips: readonly Clip[]): Clip[] {
	const all: Clip[] = [];
	for (const clip of clips) {
		const last = all.at(-1);
		if (last?.text === clip.text && Math.abs(last.at + last.seconds - clip.at) < 1e-6)
			last.seconds = clip.at + clip.seconds - last.at;
		else all.push({ ...clip });
	}
	return all;
}

/** The first and the last number a shot's keys give one setting of the light. */
const goes = (values: number[]) =>
	[...new Set([values[0], values[values.length - 1]].map(short))].join(' → ');

/** What is said of each light, by the light's name: the sun, the sky, and those the look has. */
function lightsOf(keys: readonly { light?: Light }[], lights: Lights): Map<string, string> {
	const settings = new Map<string, { light: string; name: string; values: number[] }>();
	for (const { light = {} } of keys)
		for (const [of, all] of Object.entries(light))
			for (const [name, n] of Object.entries(all)) {
				const id = `${of}.${name}`;
				const own = of === 'look' ? (lights[name] ?? REST) : of === 'sun' ? 'Sun' : 'Sky';
				const kept = settings.get(id) ?? { light: own, name, values: [] };
				settings.set(id, { ...kept, values: [...kept.values, n] });
			}
	const said = new Map<string, string>();
	for (const { light, name, values } of settings.values()) {
		const words = `${name.replaceAll('_', ' ')} ${goes(values)}`;
		said.set(light, said.has(light) ? `${said.get(light)}, ${words}` : words);
	}
	return said;
}

/** What a clip goes with, in words. */
function goesWith({ to }: Placed, { shots, lines }: FilmData): string | null {
	if (!to) return null;
	if ('world' in to) return `second ${short(to.world)} of the world`;
	if ('shot' in to) return shots.find((s) => s.id === to.shot)?.title ?? to.shot;
	const all = [...shots.flatMap((s) => s.lines ?? []), ...(lines ?? [])];
	return all.find((l) => l.id === to.line)?.text ?? to.line;
}

/** A lane for every light: what the shots set, and over it the clips of its own. */
function lightLanes(film: FilmData, starts: number[], lights: Lights): Lane[] {
	const inShots = film.shots.map((s) => lightsOf(s.keys, lights));
	const told = ({ light, until }: LightClip) =>
		lightsOf([{ light }, ...(until ? [{ light: until }] : [])], lights);
	const own = placed(film, film.lights).map((clip) => ({ clip, said: told(clip) }));
	const names = [...inShots, ...own.map((o) => o.said)].flatMap((said) => [...said.keys()]);
	const last = (name: string) => (name === REST ? 1 : 0);
	return [...new Set(names)]
		.sort((a, b) => last(a) - last(b))
		.map((name) => {
			const shots = film.shots.map((s, i) => ({
				...{ id: s.id, at: starts[i], seconds: s.seconds },
				text: inShots[i].get(name) ?? ''
			}));
			const over = own.map(({ clip, said }) => ({
				...{ id: `own-${clip.id}`, at: clip.at, seconds: clip.seconds },
				...{ text: said.get(name) ?? '', goes: goesWith(clip, film) }
			}));
			const clips = [...joined(shots.filter((c) => c.text)), ...over.filter((c) => c.text)];
			return { id: `light-${name}`, kind: 'light', name, empty: '', clips };
		});
}

const SOUNDS = [
	{ lane: 'voice', name: 'Voices', empty: 'No voices yet' },
	{ lane: 'music', name: 'Music', empty: 'No music yet' },
	{ lane: 'effect', name: 'Effects', empty: 'No effects yet' }
] as const;

export function lanesOf(film: FilmData, lights: Lights = {}): Lane[] {
	const { shots, voices = {} } = film;
	const starts = startsOf(shots);
	const each = (text: (shot: FilmData['shots'][number]) => string) =>
		shots
			.map((s, i) => ({ id: s.id, at: starts[i], seconds: s.seconds, text: text(s) }))
			.filter((clip) => clip.text);
	const lines = linesOf(film).map((l) => ({
		...{ id: `${l.shot ?? ''}-${l.id}`, at: l.at, seconds: l.seconds, text: l.text },
		...{ color: voices[l.voice]?.color },
		goes: goesWith(l.shot ? { at: 0, to: { shot: l.shot } } : l, film)
	}));
	const sounds = SOUNDS.map(({ lane, name, empty }) => ({
		...{ id: lane, kind: 'sound', name, empty },
		clips: placed(film, film.sounds)
			.filter((sound) => sound.lane === lane)
			.map((sound) => ({
				...{ id: sound.id, at: sound.at, seconds: sound.seconds, text: sound.title },
				goes: goesWith(sound, film)
			}))
	}));
	const speeds = joined(each((s) => (s.speed === 1 ? '' : `${short(s.speed)}×`)));
	const lit = lightLanes(film, starts, lights);
	const unlit = { name: REST, clips: [], empty: 'As the world is lit' };
	const own = (id: string, name: string, clips: Clip[], empty: string): Lane => ({
		...{ id, kind: id, name, clips, empty }
	});
	return [
		own(
			'video',
			'Video',
			each((s) => s.title),
			'No shots yet'
		),
		own('subtitles', 'Subtitles', lines, 'No subtitles yet'),
		...sounds,
		own('speed', 'Speed', speeds, 'All as fast as it happened'),
		...(lit.length ? lit : [{ id: 'light', kind: 'light', ...unlit }])
	];
}

/** How far the marks of a ruler are apart, in seconds, so that their times have room. */
export const stepOf = (scale: number, room = 56) =>
	[1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * scale >= room) ?? 600;
