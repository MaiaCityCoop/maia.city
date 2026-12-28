// Where a trouser leg creases. Its rows of corners fan out of the crook of the knee, so that every
// crease has an edge to run along; from the crotch folds run out over the thigh, and the kneecap
// stays smooth. A bent knee draws the valleys in, so whoever sits down gets deeper creases.
import { soft } from '../models/grow/field';
import { noise } from '../models/grow/wrap';
import type { Hold, V3 } from '../models/shape';
import { type Fold, standing } from './cloth-press';

const KNEE = 0.485;
/** Metres in front between two rows, and how close together they lie in the crook. */
const [ROW, CLOSE] = [0.03, 0.5];
export const KNEE_ROWS = [-0.075, -0.045, -0.015, 0.015, 0.045, 0.075, 0.11].map((d) => KNEE + d);
/** How far rows part around the leg: 1 in front, where a leg is 1 as well. */
const parted = (front: number) => CLOSE + (1 - CLOSE) * soft(0.1, 0.85, front);
/** Metres a corner lies off its row, for `tilt` of a wrap. */
export const fanned = (y: number, front: number) =>
	(y - KNEE) * (parted(front) - 1) * soft(0.16, 0.12, Math.abs(y - KNEE));

/** Metres a crease of the crook is high at its edge. */
const DEEP = 0.0042;
/** The creases of the crook: rows are in turn on the upper and the lower flank of one. */
function crook(turn: number, y: number, seed: number): number {
	const front = (1 + Math.cos(turn * Math.PI * 2)) / 2;
	const off = (y - KNEE) / parted(front);
	// At the sides they run out, or they stand off a bent knee like ears; down the calf sooner still.
	const ends = off < 0 ? soft(-0.105, -0.03, off) : soft(0.14, 0.09, off);
	const fade = soft(0.82, 0.36, front) * ends;
	if (!fade) return 0;
	const round = turn * 6 + seed;
	// No two are alike, and none goes all the way round, or it is the leg of a tyre man.
	const much = 0.35 + 1.1 * noise(round, (off / ROW) * 0.45 + 7);
	const wave = Math.PI * (off / ROW - 0.75) + 0.9 * (noise(round * 0.7, 3) - 0.5);
	return DEEP * fade * much * Math.cos(wave);
}

/**
 * Lines of pull, from where the cloth is held: the crotch, where seams of both legs meet, and the
 * crook of the knee. They cross what one sees of a seated thigh. 0.25 is the outside of a leg.
 */
const PULLS: readonly Fold[] = [
	{ from: [0.87, 0.8], to: [1.22, 0.84], wide: [0.022, 0.032], high: 0.016 },
	{ from: [0.84, 0.765], to: [1.22, 0.715], wide: [0.022, 0.034], high: 0.021 },
	{ from: [0.82, 0.715], to: [1.14, 0.6], wide: [0.02, 0.034], high: 0.018 },
	{ from: [0.66, 0.775], to: [0.34, 0.7], wide: [0.02, 0.034], high: 0.01 },
	// Up over the thigh and down to the shin.
	{ from: [0.4, 0.535], to: [0.04, 0.665], wide: [0.013, 0.032], high: 0.013 },
	{ from: [0.62, 0.53], to: [0.86, 0.62], wide: [0.013, 0.03], high: 0.009 },
	{ from: [0.38, 0.44], to: [0.08, 0.31], wide: [0.013, 0.034], high: 0.011 },
	{ from: [0.64, 0.43], to: [0.9, 0.33], wide: [0.013, 0.032], high: 0.009 }
];
/** Metres around a thigh, to measure how wide those are. */
export const LEG_GIRTH = 0.58;

/** Metres the creases of a leg stand out, by its turn from the front; the left leg is no mirror. */
export const creased =
	(right: boolean) =>
	(at: number, y: number): number => {
		const turn = ((right ? at : -at) + 1) % 1;
		const pull = standing(PULLS, LEG_GIRTH, turn, y - (right ? 0 : 0.012)) * soft(0.88, 0.82, y);
		return pull * (right ? 1 : 0.85) + crook(turn, y, right ? 0 : 11);
	};

/**
 * What carries a place near the knee. In front the bend is spread wide and draws the cloth tight
 * over the kneecap; behind it is short, and there the valleys follow the other bone a little.
 */
export function kneeHold(p: V3, own: (p: V3) => Hold): Hold {
	const [x, y, z] = p;
	if (y < 0.32 || y > 0.7) return own(p);
	const side = x < 0 ? -1 : 1;
	const [dx, dz] = [(x - side * 0.09) * side, z - 0.006];
	const front = (1 - dz / (Math.hypot(dx, dz) || 1)) / 2;
	const wide = 0.036 + 0.079 * soft(0.3, 0.95, front);
	const share = soft(KNEE - wide, KNEE + wide, y);
	const [shin, thigh] = own([x, KNEE, z]);
	const turn = Math.atan2(dx, -dz) / Math.PI / 2;
	const valley = Math.min(Math.max(-crook(turn, y, side > 0 ? 0 : 11) / (DEEP * 0.7), 0), 1);
	return [shin, thigh, share + (0.5 - share) * 0.24 * valley];
}
