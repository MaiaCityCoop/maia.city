// The wave for somebody who walks about the city: the one key takes the board, jumps, and lets go in
// the middle of the ride; a step back puts the board down again. After the climb one simply stands
// on the bank. Whoever moves the player asks this first and goes on as ever when it answers nothing.
//
//   const surf = surfer.step(wish, dt, time, eyes);
//   if (surf.left) stand(surf.left);      // on the deck or on the bank, looking on as before
//   if (surf.cam) return surf.cam;        // the wave has them
import type { Cam, Wish } from '../../../move/wish';
import type { Surfing } from './surfing';

export type Answer = {
	/** What the one key would do now, for whoever puts it into words. */
	does: '' | 'take' | 'wait' | 'jump' | 'let go';
	cam: Cam | null;
	left: { x: number; y: number; z: number; yaw: number } | null;
};

export class Surfer {
	private readonly answer: Answer = { does: '', cam: null, left: null };
	private readonly spot = { x: 0, y: 0, z: 0, yaw: 0 };

	constructor(readonly surfing: Surfing) {}

	step(wish: Wish, dt: number, time: number, eyes: Cam): Answer {
		const { answer, surfing } = this;
		answer.cam = answer.left = null;
		answer.does = '';
		if (surfing.phase === 'none') {
			if (!surfing.nearest(eyes.x, eyes.z)) return answer;
			answer.does = 'take';
			if (!wish.act) return answer;
			surfing.board(time, eyes);
			// The press that takes the board is not the jump.
			wish.act = false;
		}
		answer.cam = surfing.step(wish, dt, time);
		const { phase, since } = surfing;
		if (phase === 'wait') answer.does = surfing.taken ? 'wait' : 'jump';
		else if (phase === 'ride') answer.does = 'let go';
		const back = phase === 'wait' && since > 0.9 && wish.ahead < -0.6;
		if (back || (phase === 'out' && since > 0.2)) {
			answer.left = Object.assign(this.spot, surfing.leave(), { yaw: answer.cam.yaw });
			answer.does = '';
		}
		return answer;
	}
}
