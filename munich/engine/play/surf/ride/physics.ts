// A board on the standing wave, without a picture. Four things act on it: gravity pulls it down the
// face against the stream, the water drags on its belly, the rail bites and turns it, and the body
// on it wants to fall over. The feet hold the body up, badly at first and better with every second.
import {
	type Here,
	here,
	surfaceAt,
	WAVE,
	westAt,
	eastAt,
	crestAt,
	toWave
} from '../../../eisbach/plan';
import { clamp, share, swing } from '../../../move/wish';

const G = 9.81;
/** Drag of the belly per metre of water, and how fast the rail kills sideways slip, per second. */
const DRAG = 0.17;
const GRIP = 7;
/** Radians a second the board turns, per radian of edge and metre a second of water. */
const CARVE = 1.15;
/** How strongly the feet hold the body up, at first and later; and how hard one can lean. */
const HOLD = [5, 24] as const;
const PUSH = 7;
const KNOCK = 1.4;
/** Seconds until the feet know what they do. */
export const LEARN = 10;
/** Further out of balance than this nobody comes back. */
export const LIMIT = 0.78;

export type Board = {
	x: number;
	y: number;
	z: number;
	vx: number;
	vz: number;
	yaw: number;
	yawRate: number;
	/** Rail in the water, to the board's right; and the body's lean with its rate. */
	edge: number;
	lean: number;
	leanRate: number;
	/** The lean at which the turn would carry the body. */
	even: number;
	/** Seconds on the wave, and metres before the crest (negative) or past it. */
	age: number;
	past: number;
	across: number;
	foam: number;
};
export type Loss = 'balance' | 'over' | 'nose' | 'wall';

export function launch(x: number, z: number, yaw: number, vx: number, vz: number): Board {
	const rest = { yawRate: 0, edge: 0, lean: 0, leanRate: 0, even: 0, age: 0, past: -1.2 };
	return { ...{ x, y: 0, z, vx, vz, yaw, across: 0, foam: 0 }, ...rest };
}
const water: Here = here();
/** How sure the feet are after some seconds, 0 to 1. */
export const sureness = (age: number): number => {
	const t = clamp(age / LEARN, 0, 1);
	return t * t * (3 - 2 * t);
};
/** Small water knocking at the board; the same second and place always knock alike. */
const knock = (b: Board, time: number): number =>
	(KNOCK + 5 * b.foam) *
	(Math.sin(time * 5.3 + b.across * 2.1) * 0.55 +
		Math.sin(time * 8.9 + b.across * 3.7 + 1) * 0.35 +
		Math.sin(time * 1.7 + 0.4) * 0.5);

/** One short step; `side` leans to the right, `ahead` puts weight on the front foot. */
export function ride(b: Board, side: number, ahead: number, dt: number, time: number): Loss | null {
	if (!surfaceAt(b.x, b.z, time, water)) return 'wall';
	b.foam = water.foam;
	const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)];
	// The board against the water: along its nose and to its right.
	const [rx, rz] = [b.vx - water.flowX, b.vz - water.flowZ];
	const along = rx * sin - rz * cos;
	const slip = rx * cos + rz * sin;
	const fast = Math.hypot(along, slip);
	const sure = sureness(b.age);

	const drag = DRAG * (1 - 0.5 * ahead) * (1 + 0.8 * water.foam) * along * Math.abs(along);
	const grip =
		GRIP * (0.45 + Math.min(Math.abs(b.edge) * 1.6, 0.55)) * (1 - 0.6 * water.foam) * slip;
	b.vx += (G * water.up[0] * water.up[1] - drag * sin - grip * cos) * dt;
	b.vz += (G * water.up[2] * water.up[1] + drag * cos - grip * sin) * dt;
	b.x += b.vx * dt;
	b.z += b.vz * dt;

	// The rail goes along with the body, and the turn that follows carries the body: whoever leans
	// and trusts it is held. A beginner's feet do not follow yet, so nothing carries him.
	const edge = clamp(0.1 * side + (0.22 + 0.36 * sure) * b.lean, -0.62, 0.62);
	b.edge += (edge - b.edge) * share(dt, 0.09);
	const upstream = Math.atan2(-WAVE.down[0], WAVE.down[1]);
	const vane = 0.5 * swing(b.yaw, Math.atan2(rx, -rz)) + 0.06 * swing(b.yaw, upstream);
	b.yawRate += (CARVE * b.edge * fast + vane - b.yawRate) * share(dt, 0.12);
	b.yaw += b.yawRate * dt;

	b.even = Math.atan((fast * b.yawRate) / G);
	// Tipping over against what the feet do by themselves, what one asks of them, and the water.
	const [hold, calm] = [HOLD[0] + (HOLD[1] - HOLD[0]) * sure, 1.3 + 5 * sure];
	const feet = -hold * (b.lean - 0.8 * sure * b.even) + PUSH * side - calm * b.leanRate;
	b.leanRate += (G * (b.lean - b.even) + feet + knock(b, time)) * dt;
	b.lean += b.leanRate * dt;
	b.age += dt;

	const [u, v] = toWave(b.x, b.z);
	b.past = u - crestAt(v, time);
	b.across = v;
	if (Math.abs(b.lean - b.even) > LIMIT) return 'balance';
	if (b.past > 0.75) return 'over';
	if (b.past < -2.9 && b.age > 0.6) return 'nose';
	if (b.x < westAt(b.z) + 0.3 || b.x > eastAt(b.z) - 0.3) return 'wall';
	return null;
}
