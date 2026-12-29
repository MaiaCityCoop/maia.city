// The cover of a film: one still moment of its world, drawn live like every other, with a few words
// over it. It is what the film shows while it stands at its beginning.
import type { Moment } from './cut';

export type CoverData = {
	/** The world's second. */
	from: number;
	eye: number[];
	look: number[];
	fov: number;
	light?: Record<string, Record<string, number>>;
	/** A line, and under it the one that is read first, in its own colour. */
	words: string;
	big: string;
	color: string;
	/** How large the two are, in hundredths of the picture's width. */
	sizes: number[];
};

export function covering({ from, eye, look, fov, light = {} }: CoverData): Moment {
	const all = Object.entries(light).flatMap(([of, set]) =>
		Object.entries(set).map(([name, n]) => [`${of}.${name}`, n] as const)
	);
	return {
		shot: null,
		second: from,
		camera: [...eye, ...look, fov, 1],
		light: Object.fromEntries(all)
	};
}
