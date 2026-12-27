// What the view needs to know about one thing of the collection. source.ts turns the catalogue's
// records into this, so the catalogue may grow without the wall noticing.
import type { Shown } from '../../plugs/families';
import type { Limits } from '../../plugs/limits';

export type Version = {
	name: string;
	/** When it was made, as it was written down. */
	at: string;
	says: string;
	/** What was wrong with it, if it was. */
	broke?: string;
	by?: string;
	/** A picture from its own time. Such a version is a memory: its code is not here any more. */
	print?: Print;
};
/** One piece of a large sheet of pictures, in pixels. */
export type Print = {
	sheet: string;
	x: number;
	y: number;
	wide: number;
	high: number;
	/** The whole sheet. */
	all: [wide: number, high: number];
};

/** Metres east and south of Marienplatz, and what stands there. */
export type Place = { x: number; z: number; name?: string };

export type Thing = {
	id: string;
	name: string;
	family: string;
	/** One plain sentence. */
	says: string;
	/** More words to find it by, in any language. */
	words: string;
	/** Oldest first; the last one is what stands in the city today. */
	versions: Version[];
	/** The slot a choice for it is written to, if the city can take one. */
	slot?: string;
	/** Whether a seed makes a difference. */
	seeded: boolean;
	/** How many of them the city has, as far as anybody counted. */
	often: number;
	places: Place[];
	/** Metres one stands away in the city to have all of it in view. */
	reach?: number;
	/** Whether there is something to see. A shader or a movement stands on the wall as words. */
	seen: boolean;
};

/** What it is made of now, and how far each number may go. */
export type Numbers = { limits: Limits; own: unknown };

/** How a thing is asked for: which version, which seed, and its numbers if somebody moved one. */
export type Wish = { version: string; seed: number; numbers?: unknown };

export type Source = {
	things: Thing[];
	/** What answers to some typed words, the best first; everything, in order, when there are none. */
	find(text: string, family: string): Thing[];
	show(thing: Thing, wish: Wish): Promise<Shown>;
	numbers(thing: Thing, version: string): Promise<Numbers | null>;
	/** How the thing's part of the city looked while it was being made, the oldest first. */
	past(thing: Thing): Promise<Version[]>;
	/** Changes whenever the code or the data behind the pictures does. */
	print: string;
};

export const nameOf = (thing: Thing, { version, seed, numbers }: Wish): string =>
	`${thing.id}@${version}/${seed}${numbers === undefined ? '' : JSON.stringify(numbers)}`;

export const today = (thing: Thing): Version => thing.versions.at(-1)!;
