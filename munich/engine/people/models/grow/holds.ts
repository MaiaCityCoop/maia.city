// Which bones carry a point of the standing body. Two skins that lie over each other ask the same
// questions, so a sleeve moves with the shoulder it grows out of.
import { B } from '../../motion/bones';
import type { Hold, V3 } from '../shape';
import { soft } from './field';

/** How far a point belongs to the arm: 0 at the collar, 1 at the outside of the shoulder. */
const shoulder = ([x, y]: V3): number =>
	soft(-0.075, 0.045, (Math.abs(x) - 0.165) * 0.8 + (1.42 - y) * 0.45);

/** Chest above the waist, hips below it, and over the lap what the trousers under it do. */
export function trunkHold(p: V3): Hold {
	const [x, y] = p;
	if (y > 1.3) {
		const share = shoulder(p) * soft(1.335, 1.4, y);
		return [B.chest, x < 0 ? B.upperL : B.upperR, share];
	}
	if (y > 0.97) return [B.hips, B.chest, soft(0.98, 1.2, y)];
	const [hips, thigh, share] = seatHold(p);
	// Over the hips a shirt goes along with the trousers, or they come through it in a step; before
	// the belly it hangs, and its hem swings in one line instead of splitting in the middle.
	const side = 0.55 + 0.45 * soft(0.07, 0.13, Math.abs(x));
	return [hips, thigh, share * soft(0.985, 0.92, y) * side * soft(0, 0.1, Math.abs(x))];
}

/**
 * A skirt spans both legs: every point goes along with the nearer thigh and a little with the
 * other, the more the lower it hangs, so that no cleft opens between them.
 */
export function skirtHold(p: V3): Hold {
	const [x, y] = p;
	if (y > 0.97) return trunkHold(p);
	if (y > 0.78) {
		// From the hips down it goes along more and more, or the knee would come through in a step.
		const [hips, thigh, share] = seatHold(p);
		const own = share * soft(0.985, 0.92, y) * (1 - 0.38 * soft(0.79, 0.93, y));
		// The middle comes along too, or the front edge would jump where both thighs take over.
		return [hips, thigh, Math.max(own, 0.7 * soft(0.95, 0.79, y))];
	}
	const wide = 0.075 + 0.11 * soft(0.78, 0.35, y);
	return [B.thighL, B.thighR, soft(-wide, wide, x)];
}

/** The seat of trousers goes along with the legs as far as the trouser legs do. */
export function seatHold([x, y]: V3): Hold {
	const share =
		(1 - 0.72 * soft(0.78, 0.95, y)) * soft(1.04, 0.95, y) * soft(0.0, 0.055, Math.abs(x));
	return [B.hips, x < 0 ? B.thighL : B.thighR, share];
}

export function armHold(p: V3): Hold {
	const [x, y] = p;
	const [up, fore, hand] = x < 0 ? [B.upperL, B.foreL, B.handL] : [B.upperR, B.foreR, B.handR];
	if (y > 1.3) return [up, B.chest, (1 - shoulder(p)) * soft(1.32, 1.41, y)];
	if (y > 0.98) return [fore, up, soft(1.09, 1.195, y)];
	return [fore, hand, soft(0.92, 0.86, y)];
}

/** A leg bends over a hand's breadth at the knee, not at one ring. */
export function legHold([x, y]: V3): Hold {
	const [thigh, shin, foot] = x < 0 ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
	if (y > 0.8) return [thigh, B.hips, 0.5 * soft(0.8, 0.95, y)];
	if (y > 0.3) return [shin, thigh, soft(0.42, 0.55, y)];
	return [shin, foot, 0.55 * soft(0.12, 0.03, y)];
}

/** The hem of a trouser leg hangs from the shin; the shoe under it only nudges it. */
export function trouserHold(p: V3): Hold {
	const [bone, other, share] = legHold(p);
	return p[1] > 0.3 ? [bone, other, share] : [bone, other, share * 0.4];
}

/**
 * A neck twists from the collar up to where the skull begins, which is bone and goes along whole: at
 * the nape high up, ahead under the jaw. A jaw is what lies further out from the middle of the neck
 * than a throat does, `out`, and ahead of the ears, `ahead`. The shader carries heads by the same
 * line (heads.glsl.ts).
 */
export const TWIST = {
	from: 1.46,
	nape: 1.56,
	jaw: 1.52,
	middle: 0.014,
	out: [0.062, 0.09],
	ahead: [0.01, -0.03]
} as const;

/** Neck and head: how far a point goes along with the skull, and with it the jaw. */
export function headHold(p: V3): Hold {
	const [x, y, z] = p;
	if (y < 1.44) return trunkHold(p);
	const { from, nape, jaw, middle, out, ahead } = TWIST;
	const chin = soft(...out, Math.hypot(x, z - middle)) * soft(...ahead, z);
	// What slopes down to the shoulders stays with them when the head turns. That is beside the neck
	// and behind it: what lies as far out in front is the chin.
	const slope = soft(0.06, 0.084, Math.hypot(x, Math.max(z - middle, 0))) * soft(1.565, 1.525, y);
	return [B.chest, B.head, soft(from, nape + (jaw - nape) * chin, y) * (1 - slope)];
}
