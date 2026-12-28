// The grown trees of the city that stands, for a place that plants trees of its own and goes again:
// it draws them with the same models and the same pictures, so all it brings is where they stand.
import type { BufferAttribute } from 'three';
import type { Model } from './model';

/** What it takes to draw a model: its corners may lie on the card alone. */
export type Shape = Pick<Model, 'species' | 'half' | 'radius' | 'near' | 'far'>;
export type Lent = {
	models: readonly Shape[];
	/** Where the models of each species begin. */
	first: readonly number[];
	/** By model: what attributesOf() in stand.ts makes of it. */
	corners: readonly BufferAttribute[][];
};

/** Whoever plants a city says so here; the last one has the say, as with the leaves (shade.ts). */
export const lent: { trees?: Lent } = {};
