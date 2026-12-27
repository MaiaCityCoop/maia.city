// A slot is a named place in the city with a promise. A plug is one thing that keeps it. Which plug
// stands where is a choice (choice.ts). Trees, bricks, shaders and whole parts all work like this.
import { type Limits, outside } from './limits';

/** What a thing asks of the graphics card in its dearest view; `mb` is what lies on the card. */
export type Cost = { calls: number; triangles: number; mb: number };

export const NOTHING: Cost = { calls: 0, triangles: 0, mb: 0 };
/** The whole picture's budget, from BUILDING.md: 350 MB of pictures, and 256 of shapes (PLANET.md). */
export const BUDGET: Cost = { calls: 700, triangles: 4_000_000, mb: 606 };

export type Slot<T = unknown> = {
	/** 'trees.species' holds the places 'trees.species.lime' and so on. Whole parts have none: ''. */
	name: string;
	/** Raised when the promise changes. `older[1]` turns a thing that kept promise 1 into one for 2. */
	version: number;
	older?: Record<number, { limits: Limits; into(thing: any): unknown }>;
	/** What goes in, what comes out, what to watch out for: for whoever makes the next plug. */
	says: string;
	/** What stands there when nobody chose: the running code's own rows, by the last word of the name. */
	own: Readonly<Record<string, T>>;
	/** New rows are welcome too, a ginkgo beside the lime: the builder reads the whole table. */
	more?: true;
	/** What a file may bring. Only whole parts have none, for they are code: see versions/. */
	limits?: Limits;
	/** What limits cannot say: every way a thing breaks the promise. */
	wrong?(thing: T): string[];
	/** What one thing asks, and the most it may. Slow: measured once, when a plug is kept. */
	cost?(thing: T, key: string): Cost;
	most?: Cost;
};

/** What a builder may ask for. It is written down, so we know when a thing is still right. */
export type From = {
	use<T>(slot: Slot<T>, key: string): T;
	/** All rows of a slot: the city's own with the chosen and the new ones laid over them. */
	table<T>(slot: Slot<T>): Record<string, T>;
	/**
	 * Builds a thing, or shares it with whoever built the same: the same function for the same key. It
	 * may have `cost` and `dispose`. The function takes what can change only from `from`.
	 */
	make<T>(build: Builder<T>, key?: string): Promise<T>;
};
export type Builder<T> = (from: From, key: string) => T | Promise<T>;

/** The file of a plug. Its name is its slot, a word and the fingerprint of all that stands here. */
export type Facts = {
	/** The version of the promise it was made for. */
	fits: number;
	by: string;
	at: string;
	says: string;
	/** What is known to be wrong with it. */
	broke?: string;
	licence: string;
	/** Where it comes from, each with its own licence: the credits are worked out from this. */
	rests: string[];
	/** Numbers and words, never code: nothing in a plug's file runs by itself. */
	thing: unknown;
};

/** Where a thing stands: 'trees.species.lime', or 'blocks' for a whole part. */
export const placeOf = (slot: Slot<any>, key: string) => (slot.name ? `${slot.name}.${key}` : key);

const hold = (thing: unknown, limits?: Limits): void => {
	const wrong = limits ? outside(thing, limits) : [];
	if (wrong.length) throw new Error(wrong.join('; '));
};

/** The thing in a plug as a slot wants it, or an error that says why it may not stand there. */
export function fit<T>(slot: Slot<T>, facts: Facts): T {
	let { thing } = facts;
	if (facts.fits > slot.version)
		throw new Error(`is made for promise ${facts.fits}, and here ${slot.version} holds`);
	for (let v = facts.fits; v < slot.version; v++) {
		const next = slot.older?.[v];
		if (!next) throw new Error(`nobody translates promise ${v} into ${v + 1}`);
		// A stranger's numbers are looked at before anything works with them.
		hold(thing, next.limits);
		thing = next.into(thing);
	}
	hold(thing, slot.limits);
	const wrong = slot.wrong?.(thing as T) ?? [];
	if (wrong.length) throw new Error(wrong.join('; '));
	return thing as T;
}

/** In words, what a cost has too much of. */
export const overOf = (cost: Cost, may: Cost = BUDGET): string[] =>
	(Object.keys(may) as (keyof Cost)[])
		.filter((what) => cost[what] > may[what])
		.map((what) => {
			const [has, most] = [cost[what], may[what]];
			return what === 'triangles'
				? `triangles: ${(has / 1e6).toFixed(2)} of ${most / 1e6} million`
				: `${what}: ${Math.ceil(has)} of ${most}`;
		});
