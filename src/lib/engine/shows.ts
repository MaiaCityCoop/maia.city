// What a film is shown on: a stage where it has a world, paper where it is drawn. For the page and
// for a file alike.
import type { Manifest } from '../../../api/shared';
import type { Timetable } from './cut';
import { type FilmData, openedBy } from './film';
import { Paper } from './paper';
import { linked, type WorldData, dataOf } from './scene';
import { Stage } from './stage';

export type Shows = Stage | Paper;

type Open = (on: HTMLCanvasElement, say: (line: string) => void) => Promise<Shows>;
export const opensFor = openedBy<Open>((on, say) => Stage.open(on, say), Paper.open);

export async function put(on: Shows, m: Manifest, film: FilmData, cut: Promise<Timetable>) {
	if (on instanceof Paper) return on.show(m, film, (await cut).rows);
	if (!film.world) throw new Error('This film has no world to show');
	await Promise.all([cut, on.show(m, dataOf<WorldData>(linked(m, film.world)))]);
}
