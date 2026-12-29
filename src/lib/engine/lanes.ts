// A film as an editor shows it: what lies in which lane, from which of its seconds on. All of it is
// read out of the document; a lane has nothing that the film does not say.
import { type FilmData, startsOf } from './film';

/** One thing in a lane, in seconds of the film. */
export type Clip = { id: string; at: number; seconds: number; text: string; color?: string };
export type Lane = { id: string; name: string; clips: Clip[]; empty: string };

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

/** How a shot is lit, in the words of its settings. */
function lightOf(shot: FilmData['shots'][number]): string {
	const light = shot.keys.find((k) => k.light)?.light;
	if (!light) return '';
	const { contrast, window } = light.look ?? {};
	const said = [
		contrast === undefined ? 'Light' : `Contrast ${short(contrast)}`,
		window ? 'window light' : ''
	];
	return said.filter(Boolean).join(', ');
}

export function lanesOf({ shots, voices = {} }: FilmData): Lane[] {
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
	return [
		{ id: 'video', name: 'Video', clips: each((s) => s.title), empty: 'No shots yet' },
		{ id: 'subtitles', name: 'Subtitles', clips: lines, empty: 'No subtitles yet' },
		{
			id: 'speed',
			name: 'Speed',
			clips: joined(each((s) => (s.speed === 1 ? '' : `${short(s.speed)}×`))),
			empty: 'All as fast as it happened'
		},
		{ id: 'light', name: 'Light', clips: joined(each(lightOf)), empty: 'As the world is lit' },
		{ id: 'audio', name: 'Audio', clips: [], empty: 'No sound yet' }
	];
}

/** How far the marks of a ruler are apart, in seconds, so that their times have room. */
export const stepOf = (scale: number, room = 56) =>
	[1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * scale >= room) ?? 600;
