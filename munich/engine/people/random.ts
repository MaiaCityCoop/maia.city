// Chance that is always the same: a number between 0 and 1 from a thing's own number. A film shows
// the same second twice, so nobody here may roll real dice.
export const chance = (n: number, salt = 0): number => {
	let h = Math.imul(n | 0, 0x9e3779b1) ^ Math.imul((salt + 1) | 0, 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
	h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
	return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** Chance for a place, in centimetres, so a thing keeps its look when others are added. */
export const chanceAt = (x: number, z: number, salt = 0): number =>
	chance(Math.round(x * 100) * 73856093 + Math.round(z * 100) * 19349663, salt);

export const between = (a: number, b: number, t: number) => a + (b - a) * t;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function pick<T>(list: readonly T[], t: number): T {
	return list[Math.min(Math.floor(t * list.length), list.length - 1)]!;
}

/** Picks by weight: `t` runs from 0 to 1 over the whole table. */
export function weigh<T>(table: readonly (readonly [T, number])[], t: number): T {
	let left = t * table.reduce((sum, [, w]) => sum + w, 0);
	for (const [what, w] of table) if ((left -= w) < 0) return what;
	return table[table.length - 1]![0];
}
