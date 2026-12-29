// A film's document, as far as the page reads it itself: its world, and which programs cut it and
// say its words. All else in it is for those programs (cut.ts).
import type { Link } from '../../../api/shared';

type Use = { id: string; program: Link; params: Record<string, number> };
export type FilmData = { world: Link; cuts?: Use[]; says?: Use[] };
