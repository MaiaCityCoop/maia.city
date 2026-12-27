// How a small boat moves: pulled along by strokes of the oars or by a paddle wheel, held by the
// water ahead a little and aside a lot, turned by pulling harder on one side. Banks, jetties and
// other boats stop it.
import { LEVEL } from '../../../lake/place';
import { ripple } from '../../../lake/shore/ripple';
import type { Pose } from '../../../move/ride';
import type { Room } from '../../offer';
import { clearance } from './shore';

export type Hull = {
	kind: string;
	/** Inside, when somebody else rows and when one does it oneself. */
	crewed: Room;
	alone: Room;
	/** Its outline is a line of `half` metres each way, `wide` metres thick all round. */
	half: number;
	wide: number;
	/** Kilograms with the water that comes along, and what resists a turn, kg m². */
	mass: number;
	spin: number;
	/** What the water holds back: N per (m/s)², and Nm per rad/s. */
	drag: number;
	turn: number;
	/** The strongest push ahead, N, and to one side, Nm. */
	push: number;
	twist: number;
	/** Seconds of a stroke; 0 for a wheel that turns evenly. */
	beat: number;
};

/** A boat on the water: seconds, metres, radians; yaw 0 looks north and counts clockwise. */
export type Afloat = {
	x: number;
	z: number;
	yaw: number;
	vx: number;
	vz: number;
	w: number;
	/** Strokes or turns of the pedals so far. The drive is the first 0.42 of each stroke. */
	stroke: number;
	/** How hard and to which side it is worked, as it was asked last. */
	ahead: number;
	side: number;
	/** Bow up and left side up from the work, radians. */
	pitch: number;
	roll: number;
};
export const afloat = (x: number, z: number, yaw: number): Afloat => ({
	...{ x, z, yaw, vx: 0, vz: 0, w: 0, stroke: 0, ahead: 0, side: 0, pitch: 0, roll: 0 }
});

/** The part of a stroke in which the blades are in the water. */
export const DRIVE = 0.42;

/** How hard the blades pull at a moment of a stroke, 0 to 1. */
export const pullAt = (stroke: number): number => {
	const p = stroke - Math.floor(stroke);
	return p < DRIVE ? Math.sin((p / DRIVE) * Math.PI) : 0;
};

/** Moves a boat on by `h` seconds; `others` are boats it must not lie in. */
export function float(b: Afloat, hull: Hull, h: number, others: readonly Afloat[]): void {
	const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)];
	const work = Math.min(Math.max(Math.abs(b.ahead), Math.abs(b.side)), 1);
	const { beat } = hull;
	// Whoever stops rowing lifts the blades and finishes the stroke.
	const p = b.stroke - Math.floor(b.stroke);
	if (beat) {
		if (work > 0.05 || p > 0.01) b.stroke += (h / beat) * Math.max(0.55 + 0.45 * work, 0.6);
		if (work <= 0.05 && b.stroke - Math.floor(b.stroke) < p) b.stroke = Math.floor(b.stroke);
	} else b.stroke += h * b.ahead * 0.95;
	const pull = beat ? pullAt(b.stroke) : 1;
	const force = hull.push * pull * (b.ahead > 0 ? b.ahead : b.ahead * 0.6);
	const v = b.vx * sin - b.vz * cos;
	const u = b.vx * cos + b.vz * sin;
	// A wheel boat steers with its rudder: it needs some way on, or the wash of the wheel.
	const bite = beat ? pull : Math.min(Math.abs(v) * 0.8 + Math.abs(b.ahead) * 0.45, 1);
	const torque = hull.twist * bite * b.side * (beat || v > -0.1 ? 1 : -1);
	const a = (force - hull.drag * v * Math.abs(v) - 6 * v) / hull.mass;
	const s = (-hull.drag * 9 * u * Math.abs(u) - 120 * u) / hull.mass;
	b.vx += (sin * a + cos * s) * h;
	b.vz += (-cos * a + sin * s) * h;
	b.w += ((torque - hull.turn * b.w - 90 * b.w * Math.abs(b.w)) / hull.spin) * h;
	b.x += b.vx * h;
	b.z += b.vz * h;
	b.yaw += b.w * h;
	b.pitch += (a * 0.035 - b.pitch) * Math.min(h * 4, 1);
	b.roll += (-b.side * pull * 0.03 - b.w * v * 0.05 - b.roll) * Math.min(h * 4, 1);
	bump(b, hull);
	for (const o of others) if (o !== b) apart(b, hull, o);
}

/** Pushes a boat off whatever it touches; the speed into it is gone, most of the rest stays. */
function push(b: Afloat, nx: number, nz: number, deep: number, at: number): void {
	b.x += nx * deep;
	b.z += nz * deep;
	const into = b.vx * nx + b.vz * nz;
	if (into < 0) {
		b.vx -= nx * into * 1.05;
		b.vz -= nz * into * 1.05;
	}
	// A push at the bow turns the boat along the bank.
	const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)];
	const lever = (sin * nz + cos * nx) * at;
	b.yaw += Math.max(Math.min(lever * deep * 0.25, 0.02), -0.02);
	b.w *= 0.97;
}

function bump(b: Afloat, hull: Hull): void {
	for (const k of [1, -1, 0.5, -0.5, 0]) {
		const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)];
		const at = k * hull.half;
		const [x, z] = [b.x + sin * at, b.z - cos * at];
		const deep = hull.wide - clearance(x, z);
		if (deep <= 0) continue;
		const e = 0.3;
		const nx = clearance(x + e, z) - clearance(x - e, z);
		const nz = clearance(x, z + e) - clearance(x, z - e);
		const long = Math.hypot(nx, nz);
		if (long > 1e-6) push(b, nx / long, nz / long, Math.min(deep, 0.2), at);
	}
}

/** Another boat, taken as three round floats in a row. */
function apart(b: Afloat, hull: Hull, o: Afloat): void {
	if (Math.abs(o.x - b.x) + Math.abs(o.z - b.z) > 7) return;
	const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)];
	const [os, oc] = [Math.sin(o.yaw), Math.cos(o.yaw)];
	for (const k of [1, 0, -1])
		for (const j of [1, 0, -1]) {
			const at = k * hull.half;
			const [dx, dz] = [b.x + sin * at - o.x - os * j * 1.4, b.z - cos * at - o.z + oc * j * 1.4];
			const d = Math.hypot(dx, dz);
			const deep = hull.wide * 2 - d;
			if (deep > 0 && d > 1e-6) push(b, dx / d, dz / d, Math.min(deep, 0.1), at);
		}
}

/** Where the body of a boat is, with the ripple under it. */
export function poseOn(b: Afloat, time: number, out: Pose): Pose {
	const [ax, az] = [Math.sin(b.yaw), -Math.cos(b.yaw)];
	const fore = ripple(b.x + ax * 1.4, b.z + az * 1.4, time);
	const aft = ripple(b.x - ax * 1.4, b.z - az * 1.4, time);
	const left = ripple(b.x + az * 0.6, b.z - ax * 0.6, time);
	const right = ripple(b.x - az * 0.6, b.z + ax * 0.6, time);
	const pitch = (fore - aft) * 0.3 + b.pitch;
	const c = Math.cos(pitch);
	out.x = b.x;
	out.y = LEVEL + (fore + aft + left + right) * 0.22;
	out.z = b.z;
	out.fx = ax * c;
	out.fy = Math.sin(pitch);
	out.fz = az * c;
	out.steer = 0;
	out.lean = (right - left) * 0.9 - b.roll;
	return out;
}

export const speedOf = (b: Afloat): number => Math.hypot(b.vx, b.vz);
