// Where beards grow on a measured head, and which kind a man wears. The paint of the skin
// (look/beard.glsl.ts) and the tufts over it (beard.ts) follow the same lines, so both live here.
import { IDS, STRAND } from './hair-grow';

const soft = (from: number, to: number, v: number) => {
	const t = Math.min(Math.max((v - from) / (to - from), 0), 1);
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Kinds in the order of `BEARD_FROM`: from a clean chin to a moustache alone. */
export const BEARDS = ['none', 'shadow', 'stubble', 'short', 'long', 'round', 'lip'] as const;
export type BeardKind = (typeof BEARDS)[number];
/** Which share of men wears at least that: a man's own number from 0 to 1 is looked up here. */
export const BEARD_FROM = [0, 0.26, 0.45, 0.68, 0.875, 0.925, 0.965] as const;
/** Marks from here on are tufts of beards: hair of the head has all below. */
export const BEARD_CODE = IDS * STRAND.id;
/** What there are tufts for; the first three are paint alone. */
export const GROWN = ['short', 'long', 'round', 'lip'] as const;

/** The seed of a face is what the shader knows as vSeed. */
export const beardNumber = (seed: number) => (seed * 7.31) % 1;
export function beardOf(seed: number): BeardKind {
	const own = beardNumber(seed);
	let k = 0;
	while (k + 1 < BEARDS.length && own >= BEARD_FROM[k + 1]!) k++;
	return BEARDS[k]!;
}

/** The name of a beard as a piece. It goes with the head wherever pieces are sorted by name. */
export const beardName = (face: number, kind: string) => `head-beard-${face}-${kind}`;
/** The beard of a man with that seed of a face, if his has hair of its own. */
export function beardPiece(face: number, seed: number): string | null {
	const kind = beardOf(seed);
	return (GROWN as readonly string[]).includes(kind) ? beardName(face, kind) : null;
}

/** How dense a beard is at a place, 0 to 1: on jaw, chin and neck, and on the upper lip. */
export function beardAt(x: number, y: number, z: number): { jaw: number; lip: number } {
	const side = Math.abs(x);
	const back = Math.min(Math.max(((side - 0.026) / 0.038 + (z + 0.082) / 0.056) / 2, 0), 1);
	const top = mix(1.587, 1.648, back ** 1.25);
	const low = 1.512 + 0.05 * soft(-0.075, -0.012, z);
	// Below the corners of the mouth it is thin with most men.
	const thin = 1 - 0.26 * Math.exp(-(((side - 0.021) / 0.006) ** 2) - ((y - 1.562) / 0.006) ** 2);
	const jaw =
		soft(top + 0.003, top - 0.011, y) *
		soft(low - 0.006, low + 0.012, y) *
		soft(0.004, -0.012, z + 0.2 * (y - 1.6)) *
		thin;
	const arch = 1.6065 - 0.32 * side;
	const lip =
		soft(arch + 0.0015, arch - 0.004, y) *
		soft(1.581, 1.586, y) *
		soft(0.034, 0.025, side) *
		soft(-0.05, -0.07, z) *
		mix(0.7, 1, soft(0, 0.004, side));
	return { jaw, lip };
}

/** Round the mouth alone: what is left of the cheeks. */
export const roundAt = (x: number, y: number) =>
	soft(0.036, 0.028, Math.abs(x) + 0.5 * Math.max(1.545 - y, 0));
