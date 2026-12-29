// Between a film and the programs that say its words: what they read (the table program.wit
// describes) and how what they answer is drawn. Programs are anybody's, so every number is taken
// back to what can be on a picture, and their words are only ever text.
import { type FilmData, startsOf } from './film';
import { linesOf } from './places';
import type { Said } from './program';

const field = (v: string | number) => String(v).replace(/\s+/g, ' ');
const line = (...fields: (string | number)[]) => fields.map(field).join('\t');

/** The film's voices, shots and lines, each on a line of its own, in the film's seconds. */
export function wordsOf(film: Pick<FilmData, 'voices' | 'shots' | 'lines'>): string {
	const { voices = {}, shots } = film;
	const starts = startsOf(shots);
	return [
		...Object.entries(voices).map(([id, v]) => line('voice', id, v.color.slice(1), v.name)),
		...shots.map((s, i) => line('shot', s.id, starts[i], s.seconds, s.title)),
		...linesOf(film).map((l) => line('line', l.voice, l.at, l.seconds, l.text))
	].join('\n');
}

const between = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
const share = (v: number) => `${between(v, 0, 1) * 100}%`;
/** Close round the letters, and wider: words stay readable on what is as bright as they are. */
const SPREAD = ['0 0 0.12em', '0 0 0.3em', '0 0.05em 0.5em'];
const FACES = ['inherit', 'serif', 'monospace'];

/** A text's style on a picture this many pixels high. */
export function styleOf(s: Said, high: number): Record<string, string> {
	const [r, g, b, a] = s.color;
	const [x, y] = s.anchor.map((v) => (v ? `-${share(v)}` : '0%'));
	return {
		left: share(s.place[0]),
		top: share(s.place[1]),
		transform: `translate(${x}, ${y})`,
		'font-size': `${between(s.size, 0, 0.5) * high}px`,
		'max-width': share(s.wide),
		color: `color(srgb ${[r, g, b].map((v) => between(v, 0, 1)).join(' ')})`,
		// Not in the colour: that would paint the letters and their shadow anew for every step of a
		// fade, over a picture that needs the GPU 60 times a second. A finished layer only blends.
		opacity: String(between(a, 0, 1)),
		'text-shadow': SPREAD.map(
			(far) => `${far} color-mix(in srgb, black ${share(s.shade)}, transparent)`
		).join(', '),
		'font-weight': String(Math.round(between(s.weight, 100, 900))),
		'font-style': s.lean > 0.5 ? 'italic' : 'normal',
		'letter-spacing': `${between(s.spacing, -0.1, 2)}em`,
		'font-family': FACES[Math.round(between(s.face, 0, 2))]
	};
}
