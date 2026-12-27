// The heads of the measured crowd: who they are and how each differs from the mean of its kind.
// The shader still pulls every one of them about a little by its wearer's seed (heads.glsl.ts).
import { chance } from '../random';
import { FACE_MODES, type Kind, type Shares } from './contract';

export type Head = { kind: Kind; shares: Shares };
/** The movements at the end of the list are not what makes a face. */
const OWN = FACE_MODES.slice(0, -4);
/** How far most people are from the mean, as a share of a mode. */
const SPREAD = 0.55;

/** One head from its number: near the mean in most things, far from it in one or two. */
function head(kind: Kind, seed: number): Head {
	const own = (salt: number) => chance(seed, salt) + chance(seed, salt + 100) - 1;
	const shares: Shares = {};
	OWN.forEach((mode, i) => {
		shares[mode] = own(i) * SPREAD * (chance(seed, i + 200) > 0.9 ? 1.8 : 1);
	});
	const child = /boy|girl/.test(kind);
	shares.weight = own(60) * (child ? 0.2 : 0.5);
	shares.originA = Math.max(own(61) * 0.8, -0.1);
	shares.originB = Math.max(own(62) * 0.8, -0.1);
	shares.aged = child ? 0 : own(63) * 0.5;
	// The source's necks are those of people who lift weights: 145 mm across a woman's, 165 a man's.
	const slim = child ? 1.5 : /woman/.test(kind) ? 1.3 : 0.9;
	shares.neck = (shares.neck ?? 0) * 0.7 - slim;
	// Its women have the jaws of men: as wide as the bones of their cheeks.
	if (/woman|girl-11/.test(kind)) {
		shares.jaw = (shares.jaw ?? 0) * 0.6 - 0.35;
		shares.heart = (shares.heart ?? 0) * 0.7 + 0.35;
	}
	// Its ears are large and stand off; most people's lie close to the head.
	shares.earWing = (shares.earWing ?? 0) * 0.8 - 0.6;
	shares.earSize = (shares.earSize ?? 0) * 0.7 - (child ? 0.2 : 0.55);
	// Most look ahead with an easy mouth, one in four with the beginning of a smile.
	shares.smile = 0.16 + 0.18 * chance(seed, 64) + (chance(seed, 65) > 0.74 ? 0.25 : 0);
	return { kind, shares };
}

/** How many of each kind there are; a head's number is its place in this order. */
const COUNT: readonly (readonly [Kind, number])[] = [
	...([
		['man', 5],
		['man-middle', 3],
		['man-old', 2]
	] as const),
	...([
		['woman', 5],
		['woman-middle', 3],
		['woman-old', 2]
	] as const),
	...([
		['boy-6', 1],
		['girl-6', 1],
		['boy-11', 1],
		['girl-11', 1]
	] as const)
];
export const HEADS: readonly Head[] = COUNT.flatMap(([kind, many], k) =>
	Array.from({ length: many }, (_, i) => head(kind, k * 100 + i + 1))
);
const those = (...kinds: Kind[]) =>
	HEADS.flatMap(({ kind }, i) => (kinds.includes(kind) ? [i] : []));
/** Which of them men, women and children take turns with, as FACES_OF in models/head.ts. */
export const HEADS_OF = {
	man: those('man', 'man-middle'),
	oldMan: those('man-old'),
	woman: those('woman', 'woman-middle'),
	oldWoman: those('woman-old'),
	child: those('boy-6', 'girl-6', 'boy-11', 'girl-11')
} as const;
