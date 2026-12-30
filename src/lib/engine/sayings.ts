// What a film's say programs answer for one of its moments: for the page (Says.svelte) and for a
// video file (saving.svelte.ts) alike.
import type { Manifest } from '../../../api/shared';
import type { FilmData } from './film';
import type { Said } from './program';
import { type Programs, wasmOf } from './programs';
import { linked, settings } from './scene';

/** A moment: the film's second and the world's, what its cut says of its lines, and the picture. */
export type Asked = {
	second: number;
	world: number;
	words: string;
	size: readonly [number, number];
	/** The share of it at the foot that something else lies over. */
	covered: number;
};

/** Programs a film names, each with its settings and its WASM. */
export const opened = (m: Manifest, uses: FilmData['says'] = []) =>
	Promise.all(
		uses.map(async ({ program, params }) => {
			const doc = linked(m, program);
			return { doc, own: settings(doc, params), ...(await wasmOf(doc, () => {})) };
		})
	);
export type Open = Awaited<ReturnType<typeof opened>>[number];

export async function said(programs: Programs, open: Open[], now: Asked): Promise<Said[]> {
	const picture = {
		...{ picture_wide: now.size[0], picture_high: now.size[1], picture_covered: now.covered },
		world_second: now.world
	};
	const all = await Promise.all(
		open.map(async ({ doc, own, key, wasm }) => {
			const params = { ...own, ...picture };
			const given = { seed: 1, tick: Math.round(now.second * 60), params, text: now.words };
			const { answer } = await programs.run(key, wasm, given);
			if (!('says' in answer)) throw new Error(`${doc.title} says nothing`);
			return answer.says;
		})
	);
	return all.flat();
}
