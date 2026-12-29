// Where a clip lies. Every clip of a film stands by itself, at a second of the film; or it goes
// with something, and then it lies as far from that as it says, wherever that is moved to.
import type { FilmData, Line, Shot } from './film';

/** What a clip goes with: a shot, a line, or a moment in the world, as a piece that lands. */
export type To = { shot: string } | { line: string } | { world: number };
/** `at` is in seconds of the film, or from what it goes with. */
export type Placed = { at: number; to?: To };
export type Clips = Pick<FilmData, 'shots' | 'lines'>;

export const lengthOf = (shots: readonly Shot[]) => shots.reduce((n, s) => n + s.seconds, 0);
/** The film's second at which each shot begins. */
export const startsOf = (shots: readonly Shot[]) =>
	shots.map((_, i) => lengthOf(shots.slice(0, i)));

/** The film's second in which the world's second is seen for the first time. */
function seen(shots: readonly Shot[], world: number): number | undefined {
	const starts = startsOf(shots);
	const into = shots.map((s) => (world - s.from) / s.speed);
	const i = shots.findIndex((s, k) => into[k] >= 0 && into[k] < s.seconds);
	return i < 0 ? undefined : starts[i] + into[i];
}

/** Every line of a film, those in its shots and those that stand by themselves, in its seconds. */
export function linesOf(film: Clips): (Line & { shot?: string })[] {
	const starts = startsOf(film.shots);
	const inside = film.shots.flatMap((s, i) =>
		(s.lines ?? []).map((l) => ({ ...l, at: starts[i] + l.at, shot: s.id }))
	);
	const own = (film.lines ?? []).flatMap((l) => {
		const at = placeOf({ shots: film.shots }, l);
		return at === undefined ? [] : [{ ...l, at }];
	});
	return [...inside, ...own].sort((a, b) => a.at - b.at);
}

/** The film's second at which a clip begins; none if the moment it goes with is in no shot. */
export function placeOf(film: Clips, { at, to }: Placed): number | undefined {
	if (!to) return at;
	let from: number | undefined;
	if ('world' in to) from = seen(film.shots, to.world);
	else if ('line' in to) from = linesOf(film).find((l) => l.id === to.line)?.at;
	else from = startsOf(film.shots)[film.shots.findIndex((s) => s.id === to.shot)];
	return from === undefined ? undefined : from + at;
}

/** Clips with their second in the film, without those that have no place in it now. */
export const placed = <T extends Placed>(film: Clips, clips: readonly T[] = []) =>
	clips.flatMap((clip) => {
		const at = placeOf(film, clip);
		return at === undefined ? [] : [{ ...clip, at }];
	});
