// How machines move that carry people: softly off, evenly on, softly to a stand. Everything is a
// plain function of the seconds since it began, so any second can be opened directly.
export const G = 9.81;
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b);
/** 0 to 1 without a jolt at either end. */
export const soft = (t: number): number => {
	const u = clamp(t, 0, 1);
	return u * u * (3 - 2 * u);
};
/** The way gone while the pace grows as `soft` does: half of the time. */
const grown = (u: number): number => u ** 3 - u ** 4 / 2;

/** How far something is after `t` of `lasts` seconds that goes `far` in all; `on` and `off` are the
 * seconds in which it gets going and comes to a stand. */
export function run(t: number, lasts: number, far: number, on: number, off = on): number {
	const u = clamp(t, 0, lasts);
	const pace = far / (lasts - (on + off) / 2);
	const into = on * grown(Math.min(u / on, 1));
	const even = clamp(u - on, 0, lasts - on - off);
	const out = u > lasts - off ? off * (0.5 - grown((lasts - u) / off)) : 0;
	return pace * (into + even + out);
}
/** The pace of the same at `t`. */
export const paceOf = (t: number, lasts: number, far: number, on: number, off = on): number =>
	(far / (lasts - (on + off) / 2)) * Math.min(soft(t / on), soft((lasts - t) / off));

/** The part of a cycle that has gone, also before nought. */
export const within = (time: number, cycle: number): number => ((time % cycle) + cycle) % cycle;
/** A number from 0 to 1 that always is the same for the same three. */
export function luck(a: number, b = 0, c = 0): number {
	const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
	return v - Math.floor(v);
}
