// A film's document, as far as the page reads it itself: its world, and which programs cut it and
// say its words. All else in it is for those programs (cut.ts).
import type { Link } from '../../../api/shared';
import type { CoverData } from './cover';
import type { Shown, Timetable } from './cut';
import type { Shape } from './shape';

type Use = { id: string; program: Link; params: Record<string, number> };
export type Form = 'longform' | 'short' | 'snippet';
export type FilmData = {
	/** Without one the film is drawn, by `draws`. */
	world?: Link;
	draws?: Use[];
	form?: Form;
	shape?: Shape;
	/** The hash of the picture on its card. */
	thumbnail?: string;
	cover?: CoverData;
	cuts?: Use[];
	says?: Use[];
};

/** How what a film is shown on is opened. The same for every film of a kind, and for the same film
 * read anew: a page that got another way would throw away the stage and open a new one. */
export const openedBy =
	<O>(built: O, drawn: O) =>
	({ world }: FilmData): O =>
		world ? built : drawn;

/** Whether its draw programs lie over a world, instead of being all there is to see. */
export const drawsOver = ({ world, draws }: FilmData) => !!world && !!draws?.length;

/** A moment of the film as what shows it takes it: what is drawn goes by the film's own time, and is
 * seen whole unless the film has a camera. */
export function momentAt({ world }: FilmData, cut: Timetable, second: number): Shown {
	const now = cut.at(second);
	return world ? now : { ...now, second, camera: cut.hasCamera ? now.camera : [] };
}
