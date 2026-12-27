// The light of a room is baked for a handful of suns. Any real sun is a blend of the nearest ones.
import type { V3 } from './contract';

const RAD = Math.PI / 180;
/** Azimuth and altitude over Munich: low and high, morning to evening, winter to summer. */
export const SUNS: readonly (readonly [number, number])[] = [
	[62, 7],
	[92, 26],
	[128, 9],
	[132, 46],
	[165, 21],
	[180, 63],
	[204, 21],
	[228, 46],
	[236, 9],
	[268, 26],
	[298, 7]
];

export const towards = ([azimuth, altitude]: readonly [number, number]): V3 => {
	const flat = Math.cos(altitude * RAD);
	return [
		flat * Math.sin(azimuth * RAD),
		Math.sin(altitude * RAD),
		-flat * Math.cos(azimuth * RAD)
	];
};
const DIRS = SUNS.map(towards);
/** How far a baked sun speaks for its surroundings, as an angle in radians. */
const WIDE = 17 * RAD;

/** The share of every baked sun in the light of a real one; they sum to 1. */
export function sunShares(dir: readonly [number, number, number], out: Float32Array): void {
	let sum = 0;
	let nearest = Math.PI;
	for (let i = 0; i < DIRS.length; i++) {
		const d = DIRS[i]!;
		const angle = Math.acos(
			Math.min(Math.max(d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2], -1), 1)
		);
		out[i] = angle;
		nearest = Math.min(nearest, angle);
	}
	for (let i = 0; i < DIRS.length; i++) {
		// Measured from the nearest one, so a sun far from all of them still gets its light.
		const angle = out[i]!;
		const share = Math.exp((nearest * nearest - angle * angle) / (WIDE * WIDE));
		out[i] = share < 0.02 ? 0 : share;
		sum += out[i]!;
	}
	for (let i = 0; i < DIRS.length; i++) out[i]! /= sum;
}
