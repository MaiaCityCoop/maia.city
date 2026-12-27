// Where a floating thing is and how it lies, and the matrix that puts its model there. A model's
// frame is x to its left, y up from the calm water, z ahead.
import type { Matrix4 } from 'three';
import { LEVEL } from '../../../lake/place';

export type Float = {
	x: number;
	z: number;
	/** 0 looks north, a quarter turn east. */
	yaw: number;
	/** Metres over the calm water. */
	y: number;
	/** Bow up, and left side up: radians. */
	pitch: number;
	roll: number;
};
export const newFloat = (): Float => ({ x: 0, z: 0, yaw: 0, y: 0, pitch: 0, roll: 0 });

export function floatMatrix(f: Float, out: Matrix4): Matrix4 {
	const [sy, cy] = [Math.sin(f.yaw), Math.cos(f.yaw)];
	const [sp, cp] = [Math.sin(f.pitch), Math.cos(f.pitch)];
	const [sr, cr] = [Math.sin(f.roll), Math.cos(f.roll)];
	// Ahead, then what is left of it, then up; rolled about the way ahead.
	const [ax, ay, az] = [sy * cp, sp, -cy * cp];
	const [lx, lz] = [-cy, -sy];
	const [ux, uy, uz] = [-lz * ay, lz * ax - lx * az, lx * ay];
	const k = uy < 0 ? -1 : 1;
	const at = (l: number, u: number) => l * cr + u * k * sr;
	const over = (l: number, u: number) => u * k * cr - l * sr;
	return out.set(
		at(lx, ux),
		over(lx, ux),
		ax,
		f.x,
		at(0, uy),
		over(0, uy),
		ay,
		LEVEL + f.y,
		at(lz, uz),
		over(lz, uz),
		az,
		f.z,
		0,
		0,
		0,
		1
	);
}

/** onBoat() for a place that is already in a list. */
export const place = (m: Matrix4, p: readonly number[], out: [number, number, number]) =>
	onBoat(m, p[0]!, p[1]!, p[2]!, out);

/** Where a place in the boat is in the city. */
export function onBoat(m: Matrix4, x: number, y: number, z: number, out: [number, number, number]) {
	const e = m.elements;
	out[0] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
	out[1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
	out[2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
	return out;
}
