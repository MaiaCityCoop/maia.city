// The cover of a film: one still moment of its world, or two with a cut between them, drawn live
// like every other, with a few words over it. It is what the film shows while it stands at its
// beginning.
import type { Moment } from './cut';

type Line = { text: string; size: number; color: string }[];
export type StillData = {
	/** The world's second. */
	from: number;
	/** Where it is seen from; a film that is drawn has no such place. */
	eye?: number[];
	look?: number[];
	fov?: number;
	/** A scene of a drawn film, with the words in it: then `lines` are for the shelf alone. */
	scene?: string;
	light?: Record<string, Record<string, number>>;
	/** Line by line; each part has its colour, and its size in hundredths of the picture's width. */
	lines: Line[];
};
/** `cut` goes from one share of the picture's width at its top to another at its foot. */
export type CoverData = StillData & {
	beside?: StillData & { cut: number[] };
	/** Somebody at its foot: the picture's hash, their middle and height as shares of the cover's. */
	cutout?: { picture: string; title: string; at?: number; high: number };
};

type Still = Moment & { cover?: boolean };
export function covering({
	from,
	scene,
	eye = [],
	look = [],
	fov = 35,
	light = {}
}: StillData): Still {
	const all = Object.entries(light).flatMap(([of, set]) =>
		Object.entries(set).map(([name, n]) => [`${of}.${name}`, n] as const)
	);
	return {
		shot: null,
		second: from,
		...(scene ? { cover: true } : {}),
		camera: [...eye, ...look, fov, 1],
		light: Object.fromEntries(all)
	};
}

/** Where the left one of two moments is kept while the right one stands on the film's canvas. */
export type Plate<C> = {
	take(canvas: C): void;
	/** Both are there. */
	show(): void;
};
type Sized = { width: number; height: number };

/** Two moments of one world on one stage: a second stage would hold the whole world twice, which a
 * phone has no room for. The left one is drawn first and kept as a picture. */
export class Halves<C extends Sized = Sized> {
	#plate: Plate<C> | null = null;
	#key = '';
	#left: Still | null = null;
	#right: Still | null = null;
	/** The size the left one was taken in; null: it is not there. */
	#taken: string | null = null;

	holds(plate: Plate<C> | null) {
		this.#plate = plate;
		this.forget();
	}
	/** The world was put up anew: what was taken of it is old. */
	forget() {
		this.#taken = null;
	}
	/** What to draw next for the cover of the version `key`. */
	next(cover: CoverData, key: string): Still {
		if (!this.#right || key !== this.#key) {
			this.#key = key;
			this.forget();
			this.#left = cover.beside ? covering(cover) : null;
			this.#right = covering(cover.beside ?? cover);
		}
		return this.#plate && this.#left && !this.#taken ? this.#left : this.#right;
	}
	/** Told of every picture, while it is still on its canvas. */
	drawn(canvas: C, shown: object) {
		if (!this.#plate || !this.#left) return;
		const size = `${canvas.width} ${canvas.height}`;
		if (shown === this.#left) {
			this.#plate.take(canvas);
			this.#taken = size;
		} else if (shown === this.#right && this.#taken) {
			if (this.#taken === size) this.#plate.show();
			else this.forget();
		}
	}
}
