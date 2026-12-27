// A kind of tree as numbers and words alone: how it grows, what each season does to it, and the
// outline of its leaf. A stranger's file needs no trust, and a menu can turn it into sliders.
import { grow } from '../../engine/plants/grow';
import { buildModel, type Model } from '../../engine/plants/model';
import { SIDE } from '../../engine/plants/leaves';
import { sheetBytes } from '../../engine/plants/pictures';
import { type Pen, SHEET, type Sheet } from '../../engine/plants/shapes';
import { type Habit, HABIT, SPECIES, type Species } from '../../engine/plants/species';
import type { Limits } from '../limits';
import type { Cost, From, Slot } from '../slot';

type Painted = 'barkColour' | 'young' | 'summer' | 'autumn' | 'bloom';
export type Tree = Omit<Habit, Painted> & {
	barkColour: string;
	young: string;
	summer: string[];
	autumn: string[];
	bloom: string;
	/** The leaf's picture. `leaf` is its outline from the stalk at 0,0 to the tip at 0,1: a point, or a curve's six numbers. */
	sheet: {
		leaf: number[][];
		long: number;
		count: number;
		compound: 'none' | 'fingers' | 'pairs';
		flower: 'none' | 'candle' | 'ball' | 'dots';
	};
};

const written = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;
const read = (colour: string) => Number.parseInt(colour.slice(1), 16);

/** The points and curves a leaf draws, taken down by a pen that only listens. */
function lines(leaf: Sheet['leaf']): number[][] {
	const out: number[][] = [];
	const note = (...at: number[]) => void out.push(at);
	leaf({ moveTo: note, lineTo: note, bezierCurveTo: note, closePath() {} } as unknown as Pen);
	return out;
}
const drawn =
	([start, ...rest]: number[][]): Sheet['leaf'] =>
	(pen) => {
		pen.moveTo(start![0]!, start![1]!);
		for (const [a, b, c, d, e, f] of rest)
			if (c === undefined) pen.lineTo(a!, b!);
			else pen.bezierCurveTo(a!, b!, c, d!, e!, f!);
	};

const treeOf = (kind: Species): Tree => {
	const { barkColour, young, summer, autumn, bloom, ...habit } = HABIT[kind];
	const { leaf, long, count, compound = 'none', flower = 'none' } = SHEET[kind];
	return {
		...habit,
		barkColour: written(barkColour),
		young: written(young),
		summer: summer.map(written),
		autumn: autumn.map(written),
		bloom: written(bloom),
		sheet: { leaf: lines(leaf), long, count, compound, flower }
	};
};
export const habitOf = ({ sheet: _, ...tree }: Tree): Habit => ({
	...tree,
	barkColour: read(tree.barkColour),
	young: read(tree.young),
	summer: tree.summer.map(read) as [number, number],
	autumn: tree.autumn.map(read),
	bloom: read(tree.bloom)
});
export const sheetOf = ({ sheet: { compound, flower, ...sheet } }: Tree): Sheet => ({
	...sheet,
	leaf: drawn(sheet.leaf),
	...(compound !== 'none' && { compound }),
	...(flower !== 'none' && { flower })
});

/** The plants' code reads its table by name. Until it takes a row, one is lent while a model is built. */
function lent<T>(kind: Species, habit: Habit, work: () => T): T {
	const own = HABIT[kind];
	HABIT[kind] = habit;
	try {
		return work();
	} finally {
		HABIT[kind] = own;
	}
}

export function growTree(kind: Species, tree: Tree): Model[] {
	const habit = habitOf(tree);
	const seed = SPECIES.indexOf(kind) * 7 + 1;
	return lent(kind, habit, () =>
		Array.from({ length: habit.models }, (_, k) => buildModel(kind, grow(habit, seed + k)))
	);
}

/** engine/plants/stand.ts draws 26 trees near and 170 far, at worst all of the dearest model. On the
 * card lie the shapes, the leaf in two bytes a pixel, and the pictures the far trees are cards of. */
export function costOf(models: Model[]): Cost {
	const most = (of: (m: Model) => number) => Math.max(...models.map(of)) / 3;
	const arrays = models.flatMap((m) => [...Object.values(m.arrays), m.index]);
	const shapes = arrays.reduce((sum, a) => sum + a.byteLength, 0);
	const leaf = SIDE * SIDE * 2 * (4 / 3);
	return {
		calls: models.length * 2,
		triangles: 26 * most((m) => m.near.count) + 170 * most((m) => m.far.count),
		mb: (shapes + leaf + sheetBytes(models.length)) / 1e6
	};
}

const share: Limits = [0, 1];
const dress: Limits = { grown: share, young: share, bloom: share };
const metres = (most: number): Limits => ({ list: [0.2, most], least: 2, most: 2 });
const colours = (least: number, most: number): Limits => ({ list: 'colour', least, most });
const limits: Limits = {
	tall: metres(60),
	wide: { list: [0.05, 2], least: 2, most: 2 },
	model: { tall: [0.5, 60], wide: [0.3, 40], trunk: [0.01, 3] },
	clear: [0, 0.8],
	outline: { list: share, least: 7, most: 7 },
	limbs: [4, 90],
	angle: { list: [0, 130], least: 2, most: 2 },
	leader: share,
	droop: share,
	cards: [100, 4000],
	card: [0.2, 2],
	bark: { words: ['furrowed', 'patched', 'white', 'scaly'] },
	models: [1, 3],
	dress: { spring: dress, summer: dress, autumn: dress, winter: dress },
	barkColour: 'colour',
	young: 'colour',
	summer: colours(2, 2),
	autumn: colours(2, 6),
	bloom: 'colour',
	sheet: {
		leaf: { list: { list: [-1.5, 1.5], least: 2, most: 6 }, least: 3, most: 60 },
		long: [4, 80],
		count: [0, 200],
		compound: { words: ['none', 'fingers', 'pairs'] },
		flower: { words: ['none', 'candle', 'ball', 'dots'] }
	}
};

export const species: Slot<Tree> = {
	name: 'trees.species',
	version: 1,
	says: 'In: numbers and words, see engine/plants/species.ts for what each means. Out: models with a near and a far shape. The bake chooses which tree is a lime; a plug says what a lime looks like.',
	own: Object.fromEntries(SPECIES.map((kind) => [kind, treeOf(kind)])),
	limits,
	wrong: ({ models, sheet, tall }) => [
		...(Number.isInteger(models) ? [] : ['models is not a whole number']),
		...(tall[0] < tall[1]! ? [] : ['tall goes from low to high']),
		...(sheet.leaf[0]!.length === 2 && sheet.leaf.every((p) => p.length === 2 || p.length === 6)
			? []
			: ['a leaf starts at a point and goes on by points or by curves of six numbers'])
	],
	// The plants' share of the frame, from BUILDING.md.
	most: { calls: 6, triangles: 700_000, mb: 6 },
	cost: (tree, kind) => costOf(growTree(kind as Species, tree))
};

/** Grows one kind of tree: `from.make(grown, 'lime')`. */
export const grown = (from: From, kind: string) => ({
	models: growTree(kind as Species, from.use(species, kind))
});
