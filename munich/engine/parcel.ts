// A place that is too much for one piece comes as several: the lake as its shore, its boats, its beer
// garden and its people. Each says itself what it weighs, in which box it stands and from how many
// metres it is wanted; the folder of the place lists them (lake/sites.ts). Who builds them and lets
// them go is no business of the place (stream/parcel.ts).
import type { Box } from '../city/geo';
import type { Layer, Season } from '../film/types';
import type { Meadow } from './meadow';
import type { Offers } from './move/offers';
import type { Part } from './part';
import type { Kit } from './parts';
import type { PartName } from './solid/register';
import type { Eye, TileNote, Weight } from './stream/contract';
import type { Half } from './stream/sites';

/** When and from where somebody comes. */
export type Now = { season: Season; eye?: { x: number; z: number }; meadow?: Meadow };

export type Parcel = {
	name: string;
	layer: Layer;
	/** Built in pieces of a few milliseconds, one after each `yield`. */
	build(kit: Kit): Generator<unknown, Part & Offers>;
	/** What has to be here before, and is fetched, or grown beside the page, when somebody is near. */
	fetch?(kit: Kit, now: Now): Promise<unknown>;
	/** The most it ever weighs. */
	weight: Weight;
	box: Box;
	/** Where in its box it really stands, if that is a ribbon in a wide one: the nearest spot counts. */
	spots?: TileNote['spots'];
	reach(eye: Eye): number;
	/** Metres it is ranked nearer than it lies: a shore comes before the boats beside it. */
	first?: number;
	/** The part of the city whose plain houses and mapped bodies give way to this one. */
	gives?: PartName;
	/** Of those only the houses, or only the rest, for a place whose houses are a piece of their own. */
	only?: Half;
	/** Told in the very frame in which it is seen, and in the one in which it goes. */
	there?(is: boolean): void;
};

/** Metres over the ground from which on one looks down on a place from farther away, too. */
const HIGH = 45;
/** From the ground one sees it from `low` metres off its edge, from the air from `high`. */
export const seen =
	(low: number, high: number) =>
	({ above }: Eye): number =>
		above > HIGH ? high : low;

/** Everything one can ask of somebody who works beside the page, as promises. */
export type Asked<T> = {
	[K in keyof T as T[K] extends (...given: never[]) => unknown ? K : never]: T[K] extends (
		...given: infer G
	) => infer R
		? (...given: G) => Promise<Awaited<R>>
		: never;
};
