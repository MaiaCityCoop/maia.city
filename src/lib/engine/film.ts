// A film's document, as far as the page reads it itself: its world, and which programs cut it and
// say its words. All else in it is for those programs (cut.ts).
import type { Link } from '../../../api/shared';
import type { CoverData } from './cover';
import type { Shape } from './shape';

type Use = { id: string; program: Link; params: Record<string, number> };
export type Form = 'longform' | 'short';
export type FilmData = {
	world: Link;
	form?: Form;
	shape?: Shape;
	cover?: CoverData;
	cuts?: Use[];
	says?: Use[];
};
