// The ball: 430 grams, 22 centimetres. Gravity, drag, the curve a spin gives, bounces that take
// speed, grass that brakes, posts and nets. In steps of a twentieth of a second.
import { PITCH } from '../../plan/frame';
import { clamp, long } from './exact';

export const TICK = 0.05;
export const R = 0.11;
const G = 9.81;
/** Half the density of air by area and drag over mass: 30 metres a second lose a third in a second. */
const DRAG = 0.0125;
/** Speed kept straight up and along the grass in a bounce, and what rolling takes in a second. */
const [BOUNCE, SKID, ROLL] = [0.58, 0.78, 1.15];
const GOAL = { half: PITCH.goal.wide / 2, high: PITCH.goal.high, line: PITCH.long / 2 };

export type Ball = {
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	/** Turns about the upright axis: bends the way to the side, metres a second squared per metre a second. */
	spin: number;
};
export const still = (x: number, z: number, y = R): Ball => ({
	...{ x, y, z, vx: 0, vy: 0, vz: 0, spin: 0 }
});

/** One step through the air or over the grass, with nothing in the way. */
export function fly(b: Ball, wet = 1): void {
	const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
	const brake = DRAG * speed;
	const rolls = b.y <= R + 0.012 && Math.abs(b.vy) < 0.55;
	let [ax, az] = [-b.vx * brake - b.vz * b.spin, -b.vz * brake + b.vx * b.spin];
	if (rolls) {
		const along = long(b.vx, b.vz);
		if (along <= ROLL * wet * TICK) {
			b.vx = b.vz = b.vy = 0;
			b.y = R;
			return;
		}
		ax -= (b.vx / along) * ROLL * wet;
		az -= (b.vz / along) * ROLL * wet;
		b.y = R;
		b.vy = 0;
	} else b.vy -= (G + b.vy * brake) * TICK;
	b.vx += ax * TICK;
	b.vz += az * TICK;
	b.x += b.vx * TICK;
	b.y += b.vy * TICK;
	b.z += b.vz * TICK;
	b.spin *= 0.985;
	if (b.y < R && b.vy < 0) {
		b.y = R + (R - b.y) * BOUNCE;
		b.vy = -b.vy * BOUNCE;
		if (b.vy < 0.6) {
			b.vy = 0;
			b.y = R;
		}
		b.vx *= SKID;
		b.vz *= SKID;
		b.spin *= 0.5;
	}
}

/** Posts and bar throw it back; 'post' tells the crowd. */
export function frame(b: Ball, from: { x: number; y: number; z: number }): boolean {
	const line = b.x > 0 ? GOAL.line : -GOAL.line;
	if ((from.x - line) * (b.x - line) > 0 && Math.abs(b.x - line) > R + 0.06) return false;
	const off = Math.abs(Math.abs(b.z) - GOAL.half - 0.06);
	const out = b.x > 0 ? -1 : 1;
	if (off < R + 0.05 && b.y < GOAL.high + 0.1) {
		const side = Math.abs(b.z) - GOAL.half - 0.06 > 0 ? 1 : -1;
		b.vx = out * Math.abs(b.vx) * (side > 0 ? -0.35 : 0.55);
		b.vz = (b.z > 0 ? 1 : -1) * side * (Math.abs(b.vz) + 3) * 0.5;
		b.x = line + out * (side > 0 ? -0.25 : 0.25);
		return true;
	}
	if (Math.abs(b.y - GOAL.high - 0.06) < R + 0.05 && Math.abs(b.z) < GOAL.half) {
		b.vx = out * Math.abs(b.vx) * 0.5;
		b.vy = b.y > GOAL.high + 0.06 ? 4 : -3;
		b.x = line + out * 0.25;
		return true;
	}
	return false;
}

/** The steps behind both goals: where they begin, how steeply they rise, how high hands are there. */
const STAND = { from: 60.5, rise: 0.5, hands: 1.9 } as const;
/** What is behind the lines: nets, and boards that stop whatever goes out. */
export function behind(b: Ball, inNet: boolean): void {
	if (inNet) {
		const back = GOAL.line + 1.75 - 0.35 * clamp(b.y, 0, 2.4);
		if (Math.abs(b.x) > back) {
			b.x = b.x > 0 ? back : -back;
			b.vx *= -0.08;
			b.vz *= 0.3;
			b.vy *= 0.3;
		}
		if (Math.abs(b.z) > GOAL.half - 0.1) {
			b.z = b.z > 0 ? GOAL.half - 0.1 : 0.1 - GOAL.half;
			b.vz *= -0.1;
			b.vx *= 0.4;
		}
		return;
	}
	const [wide, deep] = [PITCH.wide / 2 + 3.7, GOAL.line + 4];
	if (Math.abs(b.z) > wide && b.y < 1.1) {
		b.z = b.z > 0 ? wide : -wide;
		b.vz *= -0.3;
		b.vx *= 0.6;
	}
	// The net behind the goal is six metres high; what went over it does not come back.
	if (Math.abs(b.x) > deep && Math.abs(b.x - b.vx * TICK) <= deep + 0.05 && b.y < 6) {
		b.x = b.x > 0 ? deep : -deep;
		b.vx *= b.y > 1.1 ? -0.05 : -0.3;
		b.vz *= 0.5;
	}
	// Over the net it comes down among the people behind the goal, and one of them holds it.
	const up = Math.abs(b.x) - STAND.from;
	const hands = STAND.hands + up * STAND.rise;
	if (up > 0 && b.y < hands) Object.assign(b, { y: hands, vx: 0, vy: 0, vz: 0, spin: 0 });
	if (Math.abs(b.z) > wide + 1.5) {
		b.z = b.z > 0 ? wide + 1.5 : -wide - 1.5;
		b.vz *= -0.1;
	}
}

/** Where a ball will be, step by step: x, y, z at every tenth of a second. */
export const AHEAD = 42;
export function foresee(b: Ball, path: Float64Array): void {
	const c = { ...b };
	for (let i = 0; i < AHEAD; i++) {
		path[i * 3] = c.x;
		path[i * 3 + 1] = c.y;
		path[i * 3 + 2] = c.z;
		fly(c);
		fly(c);
	}
}

/** Speed with which a pass along the grass has to leave to arrive with `rest` metres a second. */
export function paceFor(far: number, rest: number): number {
	let v = rest;
	for (let gone = 0; gone < far; gone += v * 0.1) v += (ROLL + DRAG * v * v) * 0.1;
	return v;
}

/** A high ball that comes down at a spot after `time` seconds, at height `y`. */
export function lob(b: Ball, x: number, z: number, y: number, time: number, spin = 0): Ball {
	let [push, rise] = [1, 0.5 * G * time + (y - b.y) / time];
	const steps = Math.max(Math.round(time / TICK), 1);
	let side = 0;
	const [dx, dz] = [x - b.x, z - b.z];
	const far = long(dx, dz) || 1;
	const make = (): Ball => ({
		...{ x: b.x, y: b.y, z: b.z, vy: rise, spin },
		vx: (dx / time) * push - (dz / time) * side,
		vz: (dz / time) * push + (dx / time) * side
	});
	for (let i = 0; i < 6; i++) {
		const c = make();
		let k = 0;
		// The first bounce must not spoil the aim.
		for (; k < steps; k++) {
			if (c.y + c.vy * TICK < R + 0.02 && k < steps - 1) break;
			fly(c);
		}
		// Down too soon: it has to go up faster, and would have flown on until its time.
		const early = (steps - k) * TICK;
		rise += early * G * 0.5;
		const [ex, ez] = [c.x + c.vx * early - b.x, c.z + c.vz * early - b.z];
		push *= clamp(far / Math.max((ex * dx + ez * dz) / far, 1), 0.7, 1.4);
		side -= (ez * dx - ex * dz) / (far * far);
		rise += clamp((y - c.y) / time, -2, 2);
	}
	return make();
}
