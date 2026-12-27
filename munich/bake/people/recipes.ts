// Which shape files make whom: a mean for man and woman, young, middle and old, and for boys and
// girls of 6 and 11, and the modes in which faces and bodies differ from it. A mode at 1 is as far
// as people one meets in a street; the files themselves go further.
import type { BodyMode, FaceMode, Kind } from '../../engine/people/measured/contract';

export type Mix = readonly (readonly [path: string, share: number])[];
type Ages = Record<'baby' | 'child' | 'young' | 'old', number>;

/** The source's ages: a baby is 1, a child 10, the young 25, the old 90. */
function agesAt(years: number): Ages {
	const out: Ages = { baby: 0, child: 0, young: 0, old: 0 };
	const between = (a: keyof Ages, b: keyof Ages, t: number) => {
		out[a] = 1 - t;
		out[b] = t;
	};
	if (years < 10) between('baby', 'child', (years - 1) / 9);
	else if (years < 25) between('child', 'young', (years - 10) / 15);
	else between('young', 'old', (years - 25) / 65);
	return out;
}

export const WHO: Record<Kind, { sex: 'male' | 'female'; years: number }> = {
	man: { sex: 'male', years: 28 },
	'man-middle': { sex: 'male', years: 47 },
	'man-old': { sex: 'male', years: 72 },
	woman: { sex: 'female', years: 28 },
	'woman-middle': { sex: 'female', years: 47 },
	'woman-old': { sex: 'female', years: 72 },
	'boy-6': { sex: 'male', years: 6 },
	'boy-11': { sex: 'male', years: 11 },
	'girl-6': { sex: 'female', years: 6 },
	'girl-11': { sex: 'female', years: 11 }
};

const MACRO = 'mpfb2/targets/macrodetails/';
/** The source knows three origins; this is the mean of a street in Munich, a guess. */
const MEAN = [0.72, 0.14, 0.14] as const;
const towards = (which: number, t: number) =>
	MEAN.map((v, i) => v + (+(i === which) - v) * t) as unknown as readonly [number, number, number];
type Turn = { weight?: number; muscle?: number; origin?: readonly [number, number, number] };

/** Two neighbours on a scale from -1 to 1 whose middle is the average. */
const scale = (name: string, v: number): [string, number][] =>
	(
		[
			[`${v < 0 ? 'min' : 'max'}${name}`, Math.abs(v)],
			[`average${name}`, 1 - Math.abs(v)]
		] as [string, number][]
	).filter(([, share]) => share > 0);

/** The large files for one kind of person. */
export function macro(kind: Kind, turn: Turn = {}): Mix {
	const { sex, years } = WHO[kind];
	const { weight = 0, muscle = 0, origin = MEAN } = turn;
	const out: [string, number][] = [];
	for (const [age, share] of Object.entries(agesAt(years))) {
		if (!share) continue;
		for (const [i, from] of ['caucasian', 'asian', 'african'].entries())
			out.push([`${MACRO}${from}-${sex}-${age}.target.gz`, share * origin[i]!]);
		for (const [m, a] of scale('muscle', muscle))
			for (const [w, b] of scale('weight', weight))
				out.push([`${MACRO}universal-${sex}-${age}-${m}-${w}.target.gz`, share * a * b]);
	}
	return out;
}

const T = 'mpfb2/targets/';
/** Half the way between two opposite files, on both sides of the face where it has two. */
function pair(folder: string, more: string, less: string, much = 1): [string, number][] {
	const both = /^(eye|cheek|ear)-/.test(more) ? ['l-', 'r-'] : [''];
	return both.flatMap((side): [string, number][] => [
		[`${T}${folder}/${side}${more}.target.gz`, much / 2],
		[`${T}${folder}/${side}${less}.target.gz`, -much / 2]
	]);
}
const change = (folder: string, name: string, much = 1) =>
	pair(folder, `${name}-incr`, `${name}-decr`, much);
const unit = (names: string[], much = 1): [string, number][] =>
	names.map((n) => [`faceunits01/targets/faceunits/${n}.target`, much]);
const twice = (name: string) => [`${name}Left`, `${name}Right`];

export const FACES: Record<FaceMode, Mix> = {
	long: change('head', 'head-scale-vert', 0.5),
	wide: change('head', 'head-scale-horiz', 0.5),
	deep: change('head', 'head-back-scale-depth', 0.6),
	fat: change('head', 'head-fat', 0.7),
	square: pair('head', 'head-square', 'head-oval', 0.9),
	heart: pair('head', 'head-invertedtriangular', 'head-triangular', 0.7),
	aged: change('head', 'head-age', 0.7),
	forehead: pair('forehead', 'forehead-trans-forward', 'forehead-trans-backward', 0.7),
	temples: change('forehead', 'forehead-temple', 0.8),
	browHigh: pair('eyebrows', 'eyebrows-trans-up', 'eyebrows-trans-down', 0.7),
	browAhead: pair('eyebrows', 'eyebrows-trans-forward', 'eyebrows-trans-backward', 0.8),
	browTilt: pair('eyebrows', 'eyebrows-angle-up', 'eyebrows-angle-down', 0.7),
	eyeOpen: change('eyes', 'eye-height2', 0.6),
	eyeSize: change('eyes', 'eye-scale', 0.4),
	eyeTilt: pair('eyes', 'eye-corner2-up', 'eye-corner2-down', 0.7),
	eyeFold: pair('eyes', 'eye-eyefold-down', 'eye-eyefold-up', 0.8),
	eyeBags: change('eyes', 'eye-bag', 0.8),
	cheekBones: change('cheek', 'cheek-bones', 0.9),
	cheekFull: change('cheek', 'cheek-volume', 0.8),
	cheekHollow: change('cheek', 'cheek-inner', -0.8),
	noseLong: change('nose', 'nose-scale-vert', 0.7),
	noseWide: [
		...change('nose', 'nose-scale-horiz', 0.5),
		...change('nose', 'nose-nostrils-width', 0.5)
	],
	noseAhead: change('nose', 'nose-scale-depth', 0.7),
	noseHump: change('nose', 'nose-hump', 0.8),
	noseTip: pair('nose', 'nose-point-up', 'nose-point-down', 0.7),
	noseThick: [...change('nose', 'nose-point-width', 0.6), ...change('nose', 'nose-width2', 0.6)],
	mouthWide: change('mouth', 'mouth-scale-horiz', 0.6),
	lips: [
		...change('mouth', 'mouth-upperlip-volume', 0.6),
		...change('mouth', 'mouth-lowerlip-volume', 0.6),
		...change('mouth', 'mouth-upperlip-height', 0.5),
		...change('mouth', 'mouth-lowerlip-height', 0.5)
	],
	folds: pair('mouth', 'mouth-laugh-lines-in', 'mouth-laugh-lines-out', 0.8),
	chinLong: change('chin', 'chin-height', 0.7),
	chinAhead: change('chin', 'chin-prominent', 0.8),
	jaw: [...change('chin', 'chin-width', 0.6), ...change('chin', 'chin-bones', 0.6)],
	neck: change('neck', 'neck-scale-horiz', 0.6),
	underChin: change('neck', 'neck-double', 0.8),
	earSize: change('ears', 'ear-scale', 0.6),
	earWing: change('ears', 'ear-wing', 0.7),
	smile: unit(twice('mouthSmile')),
	jawOpen: unit(['jawOpen']),
	blink: unit(twice('eyeBlink')),
	browUp: unit(['browInnerUp', ...twice('browOuterUp')])
};

/** Modes of the whole body, as shares of the large files or as files of their own. */
export const BODIES: Record<BodyMode, { turn?: (much: number) => Turn; mix?: Mix }> = {
	weight: { turn: (weight) => ({ weight }) },
	muscle: { turn: (muscle) => ({ muscle }) },
	originA: { turn: (t) => ({ origin: towards(1, t) }) },
	originB: { turn: (t) => ({ origin: towards(2, t) }) },
	belly: { mix: [[`${T}stomach/stomach-pregnant-incr.target.gz`, 0.45]] },
	shoulders: { mix: change('torso', 'measure-shoulder-dist', 0.8) },
	hips: { mix: change('hip', 'hip-scale-horiz', 0.7) },
	hands: { mix: ['l', 'r'].flatMap((s) => change('hands', `${s}-hand-scale`, 0.25)) }
};
