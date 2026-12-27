// Where the lake's own land meets the city's. Inside the lake's box its ground is the truth; for a
// few dozen metres around it the city's land bends to meet it, so nobody can see or trip over a
// step. Everything that stands in the city asks the bent height, houses and trees included.
import { cleared } from '../../city/clear';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { bare, type GreenAt } from '../meadow/contract';
import { BOX, groundAt, type LakeTree, TREES } from './place';

/** Metres over which the city's land gives in. */
const BEND = 90;
/** The two grounds overlap by this much, so no line of sky shows between them. */
const LAP = 1.5;

const held = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
export const inLake = (x: number, z: number, less = 0): boolean =>
	x > BOX.minX + less && x < BOX.maxX - less && z > BOX.minZ + less && z < BOX.maxZ - less;

/** The city's height, bent so that it runs into the lake's land. */
export function seamed(height: HeightAt): HeightAt {
	return (x, z) => {
		const [ex, ez] = [held(x, BOX.minX, BOX.maxX), held(z, BOX.minZ, BOX.maxZ)];
		const off = Math.hypot(x - ex, z - ez);
		if (off === 0) return groundAt(x, z);
		const own = height(x, z);
		if (off >= BEND) return own;
		const t = 1 - off / BEND;
		return own + (groundAt(ex, ez) - height(ex, ez)) * t * t * (3 - 2 * t);
	};
}

/** 1 while the lake stands in the city; without it the city's ground lies there as mapped. */
export const seam = { uLakeThere: { value: 0 } };

/** For the city's ground: true where the lake's own is drawn instead. */
export const SEAM_GLSL = /* glsl */ `
uniform float uLakeThere;
bool atLake(vec2 at) {
	return at.x > ${(BOX.minX + LAP).toFixed(1)} && at.x < ${(BOX.maxX - LAP).toFixed(1)}
		&& at.y > ${(BOX.minZ + LAP).toFixed(1)} && at.y < ${(BOX.maxZ - LAP).toFixed(1)};
}
`;

/** The lake's trees that the city shows. Beyond the box the city has its own, and the lake's would
 * hang metres over its ground, for there the lake only guesses the land. */
export const treesHere = (): LakeTree[] => TREES.filter(({ x, z }) => inLake(x, z));

/** The city's mapped plants without those at the lake, which brings its own. */
export const plantsElsewhere = (arrays: Arrays): Arrays => cleared(arrays, inLake);

/** The lake's map ends at its box and repeats its rim for ever: whoever asks beyond it would hear
 * of a meadow under every street of the city. */
export const lakeOnly =
	(green: GreenAt): GreenAt =>
	(x, z, out) =>
		inLake(x, z) ? green(x, z, out) : bare(out);
