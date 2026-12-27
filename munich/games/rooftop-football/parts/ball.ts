// Rooftop football, three against three. Five friends kick a ball about on a roof, one of them too
// few on our side; now and then the ball goes over the net and down into the street. Whoever picks
// it up and brings it back is in the team, and the first side with three goals has won.
import type { SoundName } from '../../../modules/door/contract';
import { city, type V3 } from '../../../modules/door/script';
import { type Kicker, type Friend, game, type Mode, type Spot, type Start } from './state';

export const [X, Z, NET, BOARDS] = [4.75, 6.62, 4.2, 1.1];
export const GOAL = { z: 5.5, wide: 1.2, high: 1.6, post: 0.045 };
/** The ball: its radius, how the air slows it, and how far spin bends its way. */
export const [R, DRAG, BEND, G] = [0.11, 0.013, 0.0058, 9.81];
export const [LONG, FIRST, RUN] = [300, 3, 4.3];
/** Our side plays towards the towers, the other one towards the street. */
export const [OURS, THEIRS] = [-1, 1];
export const START: Start[] = [
	{ side: OURS, x: -2.6, z: 2.6, looks: 120, legs: '#30353c', shirt: '#d8a21c' },
	{ side: OURS, x: 2.4, z: 4.4, looks: 7, legs: '#3b4654', shirt: '#e0b53a' },
	{ side: THEIRS, x: 0, z: -4.4, looks: 221, legs: '#24282e', shirt: '#2c5d8f' },
	{ side: THEIRS, x: -2.4, z: -2.2, looks: 28, legs: '#33383f', shirt: '#3b74a8' },
	{ side: THEIRS, x: 2.6, z: -2, looks: 40, legs: '#5a5348', shirt: '#24507c' }
];
/** The ball; `scored` says in which goal it lies, `out` that it is over the net. */
export const b = {
	...{ x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, yaw: 0, pitch: 0 },
	...{ scored: 0, out: false }
};
export const score: [ours: number, theirs: number] = [0, 0];
export const friends: Friend[] = [];
/** Everybody on the pitch, whoever only stands there too. */
export const all: Kicker[] = [];
export const here = (...more: Kicker[]) => all.splice(0, all.length, ...more, ...friends);

export const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
export const far = (a: Spot, c: Spot) => Math.hypot(a.x - c.x, a.z - c.z);
export const dice = (spread: number) => (city.chance() - 0.5) * 2 * spread;
/** Heard where it happens; what rubs along a net is not heard sixty times a second. */
const lately: Partial<Record<SoundName, number>> = {};
export function hear(
	name: SoundName,
	loud: number,
	pitch = 1,
	{ x, y = 1, z }: Spot & { y?: number } = b
) {
	if (city.time < (lately[name] ?? 0)) return;
	lately[name] = city.time + 0.09;
	city.sound(name, { x, y: Math.max(y, -21), z, loud: clamp(loud, 0, 1), pitch });
}
export const ease = (from: number, to: number, most: number) =>
	from + clamp(to - from, -most, most);
export const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function becomes(what: Mode) {
	[game.mode, game.since] = [what, 0];
}

/** Turns the ball back at a surface: how much bounces, how much its skin grips, and the spin. */
function hit(nx: number, ny: number, nz: number, deep: number, back: number, grip: number) {
	b.x += nx * deep;
	b.y += ny * deep;
	b.z += nz * deep;
	const into = b.vx * nx + b.vy * ny + b.vz * nz;
	if (into >= 0) return 0;
	const push = -(1 + (into < -0.5 ? back : 0)) * into;
	b.vx += nx * push;
	b.vy += ny * push;
	b.vz += nz * push;
	const out = b.vx * nx + b.vy * ny + b.vz * nz;
	const sx = b.vx - nx * out - R * (b.wy * nz - b.wz * ny);
	const sy = b.vy - ny * out - R * (b.wz * nx - b.wx * nz);
	const sz = b.vz - nz * out - R * (b.wx * ny - b.wy * nx);
	const slip = Math.hypot(sx, sy, sz);
	if (slip < 1e-6) return -into;
	const k = Math.min(grip * push, slip * 0.4) / slip;
	b.vx -= sx * k;
	b.vy -= sy * k;
	b.vz -= sz * k;
	const turn = (1.5 * k) / R;
	b.wx += turn * (ny * sz - nz * sy);
	b.wy += turn * (nz * sx - nx * sz);
	b.wz += turn * (nx * sy - ny * sx);
	return -into;
}

export function fly(dt: number) {
	const drag = DRAG * Math.hypot(b.vx, b.vy, b.vz);
	const { vx, vy, vz, wx, wy, wz } = b;
	b.vx += (-drag * vx + BEND * (wy * vz - wz * vy)) * dt;
	b.vy += (-G - drag * vy + BEND * (wz * vx - wx * vz)) * dt;
	b.vz += (-drag * vz + BEND * (wx * vy - wy * vx)) * dt;
	b.x += b.vx * dt;
	b.y += b.vy * dt;
	b.z += b.vz * dt;
}

function lands(floor: number, back: number, grip: number, slows: number, dt: number) {
	if (b.y >= floor + R) return;
	const hard = hit(0, 1, 0, floor + R - b.y, back, grip);
	if (hard > 0.9) hear('bounce', hard * 0.09, 1.15 - Math.min(hard, 12) * 0.02);
	const v = Math.hypot(b.vx, b.vz);
	const k = v > 0 ? Math.max(v - slows * dt, 0) / v : 0;
	b.vx *= k;
	b.vz *= k;
}

/** Posts and bar are round, so that a ball comes off them any way it likes. */
function frame(s: number) {
	for (const x of [-GOAL.wide, GOAL.wide]) {
		const [dx, dz] = [b.x - x, b.z - s * GOAL.z];
		const d = Math.hypot(dx, dz);
		if (b.y < GOAL.high && d < R + GOAL.post && d > 0)
			rings(hit(dx / d, 0, dz / d, R + GOAL.post - d, 0.62, 0.3));
	}
	const [dy, dz] = [b.y - GOAL.high, b.z - s * GOAL.z];
	const d = Math.hypot(dy, dz);
	if (Math.abs(b.x) < GOAL.wide && d < R + GOAL.post && d > 0)
		rings(hit(0, dy / d, dz / d, R + GOAL.post - d, 0.62, 0.3));
}
const rings = (hard: number) => hard > 0.6 && hear('metal', hard * 0.09, 0.7);

/** The cage, the two goals and the floor. */
export function court(dt: number, wasX: number, wasY: number) {
	const wall = (n: V3, at: number, limit: number) => {
		if (at < limit - R) return;
		const soft = b.y > BOARDS;
		const hard = hit(...n, at - limit + R, soft ? 0.16 : 0.55, 0.3);
		if (hard > 1) hear(soft ? 'net' : 'wood', hard * 0.09, 0.8);
	};
	// Over the edge of the net it is gone, unless the edge itself still stops it.
	if (b.y > NET) b.out = Math.abs(b.x) > X || Math.abs(b.z) > Z;
	else {
		wall([-Math.sign(b.x), 0, 0], Math.abs(b.x), X);
		wall([0, 0, -Math.sign(b.z)], Math.abs(b.z), Z);
	}
	const s = Math.sign(b.z) || 1;
	frame(s);
	const behind = Math.abs(b.z) > GOAL.z + 0.02;
	if (behind && wasY < GOAL.high && b.y < GOAL.high + R) {
		const inside = Math.abs(wasX) < GOAL.wide;
		const off = Math.abs(b.x) - GOAL.wide;
		if (inside && off > -R) hit(-Math.sign(b.x), 0, 0, off + R, 0.1, 0.4);
		else if (!inside && off < R) hit(Math.sign(b.x), 0, 0, R - off, 0.1, 0.4);
		if (inside && b.y > GOAL.high - R) hit(0, -1, 0, b.y - GOAL.high + R, 0.1, 0.4);
		if (inside && Math.abs(b.z) > GOAL.z + R) b.scored = s;
	} else if (behind && Math.abs(b.x) < GOAL.wide && b.y < GOAL.high + R)
		hit(0, 0.94, -0.34 * s, GOAL.high + R - b.y, 0.2, 0.3);
	// The net over a goal hangs towards the pitch: nothing stays up there.
	const above = b.y > GOAL.high && b.y < GOAL.high + 0.3 && Math.abs(b.z) > GOAL.z - 0.1;
	if (above && Math.abs(b.x) < GOAL.wide + 0.1) b.vz -= s * 5 * dt;
	lands(0, 0.7, 0.55, 0.7, dt);
}

/** Outside the net: the wall of the house, the street far below, and whatever stands in it. */
export function street(dt: number, wasX: number, wasZ: number) {
	const [dx, dz] = [4.95 + R - Math.abs(b.x), 6.8 + R - Math.abs(b.z)];
	if (dx > 0 && dz > 0 && b.y < NET) {
		if (dx < dz) hit(Math.sign(b.x), 0, 0, dx, 0.4, 0.3);
		else hit(0, 0, Math.sign(b.z), dz, 0.4, 0.3);
	}
	const floor = b.z < -6.6 && b.z > -10.2 ? 0 : city.floor(b.x, b.z);
	const stands = (x: number, z: number) => city.solid(x, z) > Math.max(b.y - floor, 0.3);
	if (b.y < -14 && stands(b.x, b.z) && !stands(wasX, wasZ)) {
		if (stands(b.x, wasZ)) [b.x, b.vx] = [wasX, -0.5 * b.vx];
		if (stands(wasX, b.z)) [b.z, b.vz] = [wasZ, -0.5 * b.vz];
	}
	// Whoever carries it up finds it within a few steps of the house, not at the next corner.
	if (Math.abs(b.x) > 20 || b.z > 24) [b.vx, b.vz] = [b.vx * 0.9, b.vz * 0.9];
	lands(floor, 0.62, 0.5, 1.1, dt);
}

/** Whoever stands in its way. */
export function bodies(by?: Kicker | null): Kicker | null {
	let met: Kicker | null = null;
	for (const o of all) {
		// Only the foot that has just kicked it lets it go; whoever leads it has it before them.
		if (o === by || (o === game.last && o.cool > 0.3) || b.y > 1.7) continue;
		// What is hooked straight up goes past everybody's knees.
		if (b.vy > 4) continue;
		const [dx, dz] = [b.x - o.x, b.z - o.z];
		const d = Math.hypot(dx, dz);
		// Before the own goal one makes oneself wide.
		const wide = R + (Math.abs(o.z + o.side * GOAL.z) < 2.4 ? 0.46 : 0.24);
		if (d > wide || d < 1e-3) continue;
		const hard = hit(dx / d, 0, dz / d, wide - d, 0.32, 0.3);
		if (hard > 2) hear('thud', hard * 0.06);
		met = o;
		if (!by) game.last = o;
	}
	return met;
}
