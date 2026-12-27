// What a line needs: words, seconds, and where it stands among the others.
import type { Cue } from '../types';
import type { Frame, Line } from './types';

export const wordsIn = (text: string) =>
	text.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

/** Seconds a line stands: as long as Maia speaks, and long enough to be read. */
export const secondsOf = (text: string, frame: Frame) =>
	Math.max(1.2, wordsIn(text) / frame.film.pace, text.length / 17);

/** A line as the film's cue. */
export const cueOf = (id: string, [at, text]: Line, frame: Frame): Cue => ({
	id,
	at,
	lasts: Math.ceil(secondsOf(text, frame) * 100) / 100,
	text
});

/** "3:07" */
export const clock = (seconds: number) =>
	`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
