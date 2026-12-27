// The lake's surface as a function of place and time. Between trees and houses there is no swell:
// long, low waves of a centimetre or two, which boats ride. The water's shader draws the same ones,
// only bent and in groups; a boat may be a centimetre off, which nobody sees.
type Wave = { x: number; z: number; long: number; high: number };

/** Way, length and height in metres. They run roughly with the wind, west to east. */
export const WAVES: readonly Wave[] = [
	{ x: 0.86, z: 0.51, long: 3.1, high: 0.007 },
	{ x: 0.62, z: 0.78, long: 1.9, high: 0.0045 },
	{ x: 0.98, z: 0.2, long: 5.3, high: 0.009 },
	{ x: 0.88, z: -0.47, long: 4.1, high: 0.005 },
	{ x: 0.24, z: 0.97, long: 2.4, high: 0.0032 }
];

/** Metres over the calm water; the surface's normal goes into `up`. */
export function ripple(x: number, z: number, time: number, up?: [number, number, number]): number {
	let [high, leanX, leanZ] = [0, 0, 0];
	for (const w of WAVES) {
		const k = (Math.PI * 2) / w.long;
		// Waves in water: the longer, the faster.
		const phase = k * (w.x * x + w.z * z) - Math.sqrt(9.81 * k) * time;
		high += w.high * Math.sin(phase);
		const slope = w.high * k * Math.cos(phase);
		leanX -= slope * w.x;
		leanZ -= slope * w.z;
	}
	if (up) {
		const long = Math.hypot(leanX, 1, leanZ);
		up[0] = leanX / long;
		up[1] = 1 / long;
		up[2] = leanZ / long;
	}
	return high;
}
