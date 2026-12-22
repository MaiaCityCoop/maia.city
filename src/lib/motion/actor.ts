// How an actor moves: it wishes, it has weight, and it makes room for whoever stands near.
import { far, STEP, TAU, turn, type Person, type Rand } from './engine';

export const person = (rand: Rand, x: number, y: number): Person => ({
	x,
	y,
	vx: 0,
	vy: 0,
	face: rand() * TAU,
	stride: rand() * 100,
	r: 17,
	ink: 'ink',
	holds: null,
	tuck: 0
});

/** How the others push an actor away: only those near, more the nearer. */
export function crowding(p: Person, others: readonly Person[], reach = 46) {
	let x = 0;
	let y = 0;
	for (const o of others) {
		if (o === p) continue;
		const dx = p.x - o.x;
		const dy = p.y - o.y;
		const d = Math.hypot(dx, dy);
		if (d >= reach || d === 0) continue;
		const k = (reach - d) / reach / d;
		// a little to the side as well, so two who meet head-on walk around each other
		x += (dx - dy * 0.6) * k;
		y += (dy + dx * 0.6) * k;
	}
	return { x, y };
}

/** Move by a wish (a velocity): actors have weight, and look where they walk. */
export function move(p: Person, wx: number, wy: number, grip = 7) {
	const k = Math.min(1, STEP * grip);
	p.vx += (wx - p.vx) * k;
	p.vy += (wy - p.vy) * k;
	p.x += p.vx * STEP;
	p.y += p.vy * STEP;
	const speed = Math.hypot(p.vx, p.vy);
	p.stride += speed * STEP;
	if (speed > 14) look(p, Math.atan2(p.vy, p.vx));
}

export function look(p: Person, angle: number, grip = 9) {
	p.face += turn(p.face, angle) * Math.min(1, STEP * grip);
}

export type Walk = { speed?: number; crowd?: readonly Person[]; reach?: number; slow?: number };
/** Walk towards a place, slowing down as it nears and making room for others; how far is left. */
export function walk(p: Person, to: { x: number; y: number }, how: Walk = {}) {
	const { speed = 170, crowd = [], reach = 46, slow = 50 } = how;
	const d = far(p, to);
	const go = d > 0.5 ? (speed * Math.min(1, d / slow)) / d : 0;
	const push = crowding(p, crowd, reach);
	move(p, (to.x - p.x) * go + push.x * speed, (to.y - p.y) * go + push.y * speed);
	return far(p, to);
}

/** Stand still, giving way to anyone who comes too near. */
export function stand(p: Person, crowd: readonly Person[] = []) {
	const push = crowding(p, crowd, 40);
	move(p, push.x * 90, push.y * 90);
}
