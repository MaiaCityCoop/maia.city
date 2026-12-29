// A film as an editor shows it: what lies in which lane, from which of its seconds on. All of it is
// read out of the document; a lane has nothing that the film does not say.
import { type FilmData, startsOf } from './film';

/** One thing in a lane, in seconds of the film. */
export type Clip = { id: string; at: number; seconds: number; text: string; color?: string };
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

/** What a shot says of each light, by the light's name: the sun, the sky, and those the look has. */
function lightsOf(shot: FilmData['shots'][number], lights: Lights): Map<string, string> {
	const settings = new Map<string, { light: string; name: string; values: number[] }>();
	for (const { light = {} } of shot.keys)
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

/** A lane for every light that a shot sets, in the order the film first does. */
function lightLanes(shots: FilmData['shots'], starts: number[], lights: Lights): Lane[] {
	const each = shots.map((s) => lightsOf(s, lights));
	const names = [...new Set(each.flatMap((said) => [...said.keys()]))];
	const last = (name: string) => (name === REST ? 1 : 0);
	return names
		.sort((a, b) => last(a) - last(b))
		.map((name) => ({
			...{ id: `light-${name}`, kind: 'light', name, empty: '' },
			clips: joined(
				shots
					.map((s, i) => ({
						...{ id: s.id, at: starts[i], seconds: s.seconds },
						text: each[i].get(name) ?? ''
					}))
					.filter((clip) => clip.text)
			)
		}));
}

const SOUNDS = [
	{ lane: 'voice', name: 'Voices', empty: 'No voices yet' },
	{ lane: 'music', name: 'Music', empty: 'No music yet' },
	{ lane: 'effect', name: 'Effects', empty: 'No effects yet' }
] as const;

export function lanesOf({ shots, voices = {} }: FilmData, lights: Lights = {}): Lane[] {
	const starts = startsOf(shots);
	const each = (text: (shot: FilmData['shots'][number]) => string) =>
		shots
			.map((s, i) => ({ id: s.id, at: starts[i], seconds: s.seconds, text: text(s) }))
			.filter((clip) => clip.text);
	const lines = shots.flatMap((s, i) =>
		(s.lines ?? []).map((l) => ({
			id: l.id,
			at: starts[i] + l.at,
			seconds: l.seconds,
			text: l.text,
			color: voices[l.voice]?.color
		}))
	);
	const sounds = SOUNDS.map(({ lane, name, empty }) => ({
		...{ id: lane, kind: 'sound', name, empty },
		clips: shots.flatMap((s, i) =>
			(s.sounds ?? [])
				.filter((sound) => sound.lane === lane)
				.map((sound) => ({
					...{ id: `${s.id}-${sound.id}`, at: starts[i] + sound.at },
					...{ seconds: sound.seconds, text: sound.title }
				}))
		)
	}));
	const speeds = joined(each((s) => (s.speed === 1 ? '' : `${short(s.speed)}×`)));
	const lit = lightLanes(shots, starts, lights);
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
