// What a film is shown on: a stage where it has a world, paper where it is drawn. For the page and
// for a file alike.
import type { Manifest } from '../../../api/shared';
import type { Timetable } from './cut';
import { drawsOver, type FilmData, openedBy } from './film';
import type { Size } from './pace';
import { Paper } from './paper';
import { linked, type WorldData, dataOf } from './scene';
import { Stage } from './stage';

export type Shows = Stage | Paper;

type Open = (on: HTMLCanvasElement, say: (line: string) => void) => Promise<Shows>;
export const opensFor = openedBy<Open>((on, say) => Stage.open(on, say), Paper.open);

/** A film's drawings over its world, moment by moment, in a picture of just this size. */
export async function drawnOver(m: Manifest, film: FilmData, rows: string, size: Size) {
	if (!drawsOver(film)) return null;
	const canvas = document.createElement('canvas');
	const paper = Paper.over(canvas);
	paper.exact = size;
	await paper.show(m, film, rows);
	const at = async (second: number) => {
		const next = await paper.at(second);
		return () => (next && paper.draw(next, { camera: [] }) ? canvas : null);
	};
	return { at, close: () => paper.close() };
}

export async function put(on: Shows, m: Manifest, film: FilmData, cut: Promise<Timetable>) {
	if (on instanceof Paper) return on.show(m, film, (await cut).rows);
	if (!film.world) throw new Error('This film has no world to show');
	await Promise.all([cut, on.show(m, dataOf<WorldData>(linked(m, film.world)))]);
}
