// The oar as everybody sees it: where its handle and its blade are for a sweep and a dip, and the
// stroke of those who row by the clock instead of by a hand on a key.
import type { Matrix4 } from 'three';
import { clamp, ease } from '../../../move/wish';
import { INBOARD, PRESS } from '../model/oar';
import { LOCK, lockX } from '../model/fitout';
import type { Oar } from './oars';

/** Radians the oar slopes down to a blade in the water, and to one that flies over it. */
const [DEEP, HIGH] = [0.36, 0.205];
export const HOLD = INBOARD - 0.06;

export type Arm = Pick<Oar, 'sweep' | 'dip' | 'flat'>;
const slope = (o: Arm): number => HIGH + (DEEP - HIGH) * o.dip;

/** A point of an oar in the boat, `out` metres outboard of its rowlock; 0 is the left oar. */
export function onOar(o: Arm, side: 0 | 1, out: number, to: number[]): number[] {
	const s = side ? -1 : 1;
	const down = slope(o);
	const flat = Math.cos(down) * out;
	to[0] = s * (lockX() - 0.028 + Math.cos(o.sweep) * flat);
	to[1] = LOCK.y - 0.01 - Math.sin(down) * out;
	to[2] = LOCK.z + Math.sin(o.sweep) * flat;
	return to;
}

/** The oar's matrix in the boat. Its model lies along x, handle on the positive side. */
export function oarMatrix(o: Arm, side: 0 | 1, m: Matrix4): Matrix4 {
	const s = side ? -1 : 1;
	const down = slope(o);
	const [cd, sd] = [Math.cos(down), Math.sin(down)];
	// To the handle; then up across the oar; then what is square to both.
	const [xx, xy, xz] = [-s * Math.cos(o.sweep) * cd, sd, -Math.sin(o.sweep) * cd];
	const flat = Math.hypot(xx, xz);
	const [ux, uy, uz] = [(-xx * xy) / flat, flat, (-xz * xy) / flat];
	const [zx, zy, zz] = [xy * uz - xz * uy, xz * ux - xx * uz, xx * uy - xy * ux];
	const turn = o.flat * 1.4 * s;
	const [c, d] = [Math.cos(turn), Math.sin(turn)];
	return m.set(
		...[xx, ux * c + zx * d, zx * c - ux * d, s * (lockX() - 0.028)],
		...[xy, uy * c + zy * d, zy * c - uy * d, LOCK.y - 0.01],
		...[xz, uz * c + zz * d, zz * c - uz * d, LOCK.z],
		...([0, 0, 0, 1] as const)
	);
}

/** Seconds of one stroke of those who row by the clock. */
export const BEAT = 2.7;
/** The share of it in which the blade is under water. */
export const DRIVE = 0.4;
/** Writes an oar at a share of its stroke; `effort` 0 lets it rest, 1 is a full stroke. */
export function byClock(share: number, effort: number, out: Arm): Arm {
	const u = share - Math.floor(share);
	const [far, near] = [0.72, -0.5];
	if (u < DRIVE) {
		out.sweep = far + (near - far) * (u / DRIVE) ** 1.15;
		out.dip = 1;
		out.flat = 0;
	} else {
		const back = (u - DRIVE) / (1 - DRIVE);
		out.sweep = near + (far - near) * ease(clamp((back - 0.12) / 0.74, 0, 1));
		out.dip = Math.max(1 - back / 0.13, (back - 0.9) / 0.1, 0);
		out.flat = clamp((back - 0.06) / 0.14, 0, 1) * clamp((0.9 - back) / 0.14, 0, 1);
	}
	out.sweep = 0.12 + (out.sweep - 0.12) * effort;
	out.dip *= effort > 0.4 ? 1 : 0;
	out.flat = 1 - (1 - out.flat) * effort;
	return out;
}

/** Where the blade's middle is, as metres outboard. */
export const BLADE = PRESS;
