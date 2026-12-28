// The front door of the measured body. The city asks here and nowhere deeper; contract.ts says what
// is behind it and who builds which part.
import { load } from '../../../city/pack';
import type { Fine } from '../models/paint';
import type { Shape } from '../models/shape';
import type { Form, Kind, Shares } from './contract';
import { beardFrom } from './beard';
import { beardName, GROWN } from './beard-field';
import { foldsIn, formOf, type PeopleFile, read, yokeOf } from './file';
import { measuredHairOf } from './hair';
import { OF_CHILDREN, THIN } from './hair-more';
import { clearOf, thinHairOf } from './hair-old';
import { type HatKind, measuredHatOf } from './hats';
import { headFrom } from './head';
import { armInto, type Limb, legInto } from './limbs';
import { bodyShown } from './switch';
import { HEADS, HEADS_OF } from './who';

export type { Fine, Limb };
export type { Form, Hull, Kind, Shares } from './contract';
export { type Body, bodyShown, showBody } from './switch';
export { HEADS, HEADS_OF };
export { beardPiece } from './beard-field';
export { EXTRA } from './hair-more';
export { fairer, hairFor } from './who-hair';
export { HAT_STYLES } from './hats';

let file: PeopleFile | null = null;

/** Whether people are measured ones: asked for, and their file is here. */
export const isMeasured = (): boolean => !!file && bodyShown() === 'measured';

/** Hands over the bytes of assets/people.bin, unzipped: for tests and tools. */
export function givePeople(bytes: ArrayBuffer | null): void {
	file = bytes && read(bytes);
}
/** The same for whoever has read them already (engine/maker.ts). */
export function usePeople(read: PeopleFile): void {
	file = read;
}

let made: Promise<void> = Promise.resolve();
/** Kept when nobody who opens a wardrobe has to make its models any more. */
export const peopleMade = (): Promise<void> => made;

/**
 * Fetches the measured body if it is wanted. To be waited for before the first wardrobe opens,
 * because every model is made once. Without the file people are the grown ones. The city gives
 * `aside` (engine/aside.ts), which makes the models meanwhile, and waits for peopleMade() too. It is not
 * known here, because what it starts reads this very file.
 */
export async function openPeople(aside?: (file: PeopleFile) => Promise<void>): Promise<void> {
	if (file || bodyShown() !== 'measured') return;
	try {
		const url = new URL('../../../assets/people.bin', import.meta.url).href;
		file = (await load(url)) as PeopleFile;
		if (aside) made = aside(file);
	} catch (error) {
		console.warn('people stay grown:', error);
	}
}

const here = (): PeopleFile => {
	if (!file) throw new Error('assets/people.bin is not here; ask isMeasured() first');
	return file;
};

export const measuredHead = (fine: Fine, face: number): Shape =>
	headFrom(here(), HEADS[face % HEADS.length]!, fine);
/** Beards with hair of their own, for every man's head: the names of their pieces and what they are. */
export const BEARD_PIECES = HEADS_OF.man
	.concat(HEADS_OF.oldMan)
	.flatMap((face) => GROWN.map((kind) => ({ name: beardName(face, kind), face, kind })));
export const measuredBeard = (face: number, kind: (typeof GROWN)[number], fine: Fine): Shape =>
	beardFrom(here(), HEADS[face]!, kind, fine);
/** Hair of a cut by its name in models/styles.ts. */
export const measuredHair = (name: string, fine: Fine): Shape =>
	THIN[name]
		? thinHairOf(here(), THIN[name], fine)
		: OF_CHILDREN.has(name)
			? clearOf(measuredHairOf(here(), name, fine))
			: measuredHairOf(here(), name, fine);
/** A hat, a cap or a hood with the hair that shows under it; `style` counts through HAT_STYLES. */
export const measuredHat = (kind: HatKind, fine: Fine, style: number): Shape =>
	measuredHatOf(here(), kind, fine, style);
/** Adds the skin of a right or left arm, from the finger tips up to a height; `hem` of its sleeve. */
export const measuredArm = (s: Shape, who: Limb, to?: number, hem?: number): void =>
	armInto(s, here(), who, to, hem);
export const measuredLeg = (s: Shape, who: Limb, from: number, to: number): void =>
	legInto(s, here(), who, from, to);
/** The smooth hull, at least 6 mm outside the body, over which cloth is cut. */
export const form = (kind: Kind, build: Shares = {}): Form => formOf(here(), kind, build);
/** The sheet that lies over the shoulders. */
export const yoke = (kind: Kind) => yokeOf(here(), kind);
/** How clothes fold: the maps of look/folds.ts, by their number there. */
export const measuredFolds = () => foldsIn(here());
