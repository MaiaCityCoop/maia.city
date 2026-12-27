// The page behind film/surf.ts: the wave's own stage, and a ride that a script surfs instead of
// hands, so that the same shot always shows the same turn.
import type { EisbachStage } from '../../eisbach/stage';
import '../../eisbach/stage';
import { ZERO } from '../../eisbach/plan';
import { newWish } from '../../move/wish';
import { calm } from './ride/hands';
import type { Phase } from './ride/surfing';
import type { People } from './scene/people';

export type Script = {
	/** The second at which the board is taken, and how long until the picture. */
	from: number;
	long: number;
	/** Second of the jump; without it the wave stays somebody else's. */
	jump?: number;
	/** What the hands do on the wave: a calm carver, nothing at all, or all weight on one side. */
	hands?: 'calm' | 'none' | 'right' | 'left';
	/** Seen from outside: metres ahead of the body, to its right, up, and the lens. */
	outside?: [number, number, number, number];
};
type V3 = [number, number, number];
export type Seen = { eye: V3; look: V3; fov: number };
declare global {
	var eisbach: EisbachStage;
	var surf: (script: Script) => Seen;
}

globalThis.surf = (s) => {
	const { scene, camera } = globalThis.eisbach;
	const people = scene.getObjectByName('people')!.userData.people as People;
	const { surfing } = people;
	const phase = (): Phase => surfing.phase;
	surfing.phase = 'none';
	surfing.board(s.from);
	surfing.taken = false;
	const wish = newWish();
	const step = 1 / 60;
	for (let i = 0; i * step < s.long; i++) {
		const t = i * step;
		Object.assign(wish, newWish(), { act: Math.abs(t - (s.jump ?? -9)) < step / 2 });
		const b = phase() === 'ride' ? surfing.board_ : null;
		if (b && s.hands === 'calm') [wish.side, wish.ahead] = calm(b, t);
		else if (b && s.hands !== 'none') wish.side = s.hands === 'right' ? 1 : -1;
		surfing.step(wish, step, s.from + t);
		people.follow(s.from + t);
	}
	const { cam, at, board_ } = surfing;
	if (s.outside) {
		const [ahead, right, up, fov] = s.outside;
		const body = phase() === 'ride' ? board_! : at;
		const [sin, cos] = [Math.sin(body.yaw), Math.cos(body.yaw)];
		camera.up.set(0, 1, 0);
		people.watched = true;
		return {
			eye: [
				body.x + sin * ahead + cos * right,
				body.y - ZERO + up,
				body.z - cos * ahead + sin * right
			],
			look: [body.x, body.y - ZERO + 0.8, body.z],
			fov
		};
	}
	people.watched = false;
	const [sy, cy] = [Math.sin(cam.yaw), Math.cos(cam.yaw)];
	const [sp, cp] = [Math.sin(cam.pitch), Math.cos(cam.pitch)];
	camera.up.set(cy * Math.sin(cam.roll), Math.cos(cam.roll), sy * Math.sin(cam.roll));
	return {
		eye: [cam.x, cam.y - ZERO, cam.z],
		look: [cam.x + sy * cp * 6, cam.y - ZERO + sp * 6, cam.z - cy * cp * 6],
		fov: cam.fov
	};
};
