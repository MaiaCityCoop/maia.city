// Small numbers everybody here needs. Chance is a hash of a thing's own number, never real dice.
export const chance = (n: number, salt = 0): number => {
	let h = Math.imul((n | 0) + 77, 0x9e3779b1) ^ Math.imul((salt + 1) | 0, 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
	h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
	return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b);
export const between = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 to 1 without a jolt at either end. */
export const ease = (t: number): number => {
	const u = clamp(t, 0, 1);
	return u * u * (3 - 2 * u);
};
/** The shorter way round from one angle to another. */
export const swing = (from: number, to: number): number => {
	const d = (to - from) % (Math.PI * 2);
	return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};
/** Slow wandering between -1 and 1 that never repeats soon: how people sway and look around. */
export const drift = (time: number, seed: number, pace = 1): number =>
	0.6 * Math.sin(time * 0.71 * pace + chance(seed, 31) * 6.3) +
	0.4 * Math.sin(time * 1.63 * pace + chance(seed, 32) * 6.3);
