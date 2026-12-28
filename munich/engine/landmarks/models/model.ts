// What a landmark is to the rest of the engine: a place, how far it reaches, and how to mould it.
import type { HeightAt } from '../../../city/height';
import type { Clay, V2 } from '../kit/clay';

export type Model = {
	name: string;
	/** Middle of the building and the radius that holds all of it, in metres. */
	at: V2;
	reach: number;
	/** Metres within which the small parts show, where that is less than for the others. */
	near?: number;
	make(c: Clay, ground: HeightAt): void;
	/** The same, one part after the other, where all at once would hold up a running picture. */
	parts?: readonly ((c: Clay, ground: HeightAt) => void)[];
};
