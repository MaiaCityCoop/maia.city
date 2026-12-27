// Which bones carry a point of the standing body. Two skins that lie over each other ask the same
// questions, so a sleeve moves with the shoulder it grows out of.
import { B } from '../../motion/bones';
import type { Hold, V3 } from '../shape';
import { soft } from './field';

/** How far a point belongs to the arm: 0 at the collar, 1 at the outside of the shoulder. */
const shoulder = ([x, y]: V3): number =>
	soft(-0.075, 0.045, (Math.abs(x) - 0.165) * 0.8 + (1.42 - y) * 0.45);

/** Chest above the waist, hips below it, and over the lap whatever the leg does. */
export function trunkHold(p: V3): Hold {
	const [x, y] = p;
	if (y > 1.3) {
		const share = shoulder(p) * soft(1.335, 1.4, y);
		return [B.chest, x < 0 ? B.upperL : B.upperR, share];
	}
	if (y > 0.97) return [B.hips, B.chest, soft(0.98, 1.2, y)];
	const side = x < 0 ? B.thighL : B.thighR;
	return [B.hips, side, 0.94 * soft(0.95, 0.72, y) * soft(0.0, 0.07, Math.abs(x))];
}

/** The seat of trousers goes along with the legs as far as the trouser legs do. */
export function seatHold([x, y]: V3): Hold {
	const share = (1 - 0.5 * soft(0.8, 0.95, y)) * soft(1.04, 0.95, y) * soft(0.0, 0.05, Math.abs(x));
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

/** Neck and head: the nape bends over a few centimetres. */
export function headHold(p: V3): Hold {
	if (p[1] < 1.44) return trunkHold(p);
	return [B.chest, B.head, soft(1.45, 1.535, p[1])];
}
