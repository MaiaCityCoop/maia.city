// Hands that surf by themselves, for films and tests: the same shot always shows the same turn.
import { WAVE } from '../../../eisbach/plan';
import { clamp } from '../../../move/wish';
import type { Board } from './physics';

const UP = Math.atan2(-WAVE.down[0], WAVE.down[1]);
/** Somebody with a calm hand: keeps upright and carves from side to side. */
export function calm(b: Board, t: number): [side: number, ahead: number] {
	const goal = 0.2 + 1.6 * Math.sin(t * 0.75);
	const off = Math.atan2(Math.sin(b.yaw - UP), Math.cos(b.yaw - UP));
	const steer = 1.1 * (-clamp((goal - b.across) * 0.35, -0.4, 0.4) - off) - 0.75 * b.yawRate;
	const side = clamp(b.age / 6, 0.25, 1) * steer - 1.5 * (b.lean - b.even) - 0.55 * b.leanRate;
	return [clamp(side, -1, 1), clamp(0.6 * (b.past + 1.3), -1, 1)];
}
