// The timetables of the films in view. A film's programs work each out once, in a worker, when the
// page first shows that version.
import type { Manifest } from '../../../api/shared';
import { cutBy, rowsOf, type Timetable } from './cut';
import type { FilmData } from './film';
import { Programs, wasmOf } from './programs';
import { dataOf, dialsOf, linked, settings } from './scene';

/** Two beside each other, and the ones just looked at. */
const KEPT = 6;

export class Cuts {
	#programs = new Programs();
	#all = $state.raw<ReadonlyMap<string, Timetable>>(new Map());

	of = (m: Manifest | null) => (m ? this.#all.get(m.hash) : undefined);

	async take(m: Manifest): Promise<Timetable> {
		const known = this.of(m);
		if (known) return known;
		const film = dataOf<FilmData>(m.docs[m.root]);
		const { title } = m.docs[m.root];
		if (!film.cuts?.length) throw new Error(`${title} names no programs that cut it (data.cuts)`);
		const programs = await Promise.all(
			film.cuts.map(async ({ program, params }) => {
				const doc = linked(m, program);
				const { key, wasm } = await wasmOf(doc, () => {});
				return async (text: string) => {
					const given = { seed: 1, tick: 0, params: settings(doc, params), text };
					const { answer } = await this.#programs.run(key, wasm, given);
					if (!('cut' in answer)) throw new Error(`${doc.title} cuts nothing`);
					return answer.cut;
				};
			})
		);
		const dials = film.world ? rowsOf(dialsOf(m, film.world), ['settings']) : [];
		const rows = [...rowsOf(film), ...dials];
		const cut = await cutBy(rows, programs);
		this.#all = new Map([...this.#all, [m.hash, cut] as const].slice(-KEPT));
		return cut;
	}

	close = () => this.#programs.close();
}
