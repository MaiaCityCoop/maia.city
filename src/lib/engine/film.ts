// A film's document, as far as the page reads it itself: its world, and which programs cut it and
// say its words. All else in it is for those programs (cut.ts).
import type { Link } from '../../../api/shared';
import type { CoverData } from './cover';
import type { Shown, Timetable } from './cut';
import type { Shape } from './shape';

type Use = { id: string; program: Link; params: Record<string, number> };
export type Form = 'longform' | 'short';
export type FilmData = {
	/** Without one the film is drawn, by `draws`. */
	world?: Link;
	draws?: Use[];
	form?: Form;
	shape?: Shape;
	cover?: CoverData;
	cuts?: Use[];
	says?: Use[];
};

/** A moment of the film as what shows it takes it: what is drawn goes by the film's own time. */
export const momentAt = ({ world }: FilmData, cut: Timetable, second: number): Shown =>
	world ? cut.at(second) : { ...cut.at(second), second };
