// What was seen before counts only as far as it could be here now. The drawn pixel and the four
// around it say between which colours that is; whatever lies outside of them is something that has
// gone, and is drawn back to the edge of what they allow. The same sum as text for the card and as
// numbers for the gate, both from the same rows.
export type Colour = readonly [number, number, number];
type Rows = readonly [Colour, Colour, Colour];

/** Brightness and two colours: along these a box around a few colours of one thing is a tight one. */
const SPLIT: Rows = [
	[0.25, 0.5, 0.25],
	[0.5, 0, -0.5],
	[-0.25, 0.5, -0.25]
];
const JOINED: Rows = [
	[1, 1, -1],
	[1, 0, 1],
	[1, -1, -1]
];
/** A wall of one colour still has the grain of eight bits. */
const GRAIN = 0.008;

const along = (rows: Rows, c: Colour): Colour =>
	rows.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]) as unknown as Colour;
export const split = (c: Colour): Colour => along(SPLIT, c);
export const joined = (c: Colour): Colour => along(JOINED, c);

/** What the five drawn pixels, already split, allow the past to be; `box`: how many spreads. */
export function allowed(old: Colour, five: readonly Colour[], box: number): Colour {
	const middle = [0, 1, 2].map((i) => five.reduce((sum, c) => sum + c[i]!, 0) / five.length);
	const wide = middle.map((m, i) => {
		const spread = five.reduce((sum, c) => sum + c[i]! ** 2, 0) / five.length - m * m;
		return box * Math.sqrt(Math.max(spread, 0)) + GRAIN;
	});
	const beyond = Math.max(...old.map((v, i) => Math.abs(v - middle[i]!) / wide[i]!), 1);
	return old.map((v, i) => middle[i]! + (v - middle[i]!) / beyond) as unknown as Colour;
}

const line = (rows: Rows) => rows.map((r) => `dot(c, vec3(${r.join(', ')}))`).join(', ');
export const CLIP_GLSL = /* glsl */ `
vec3 split(vec3 c) { return vec3(${line(SPLIT)}); }
vec3 joined(vec3 c) { return vec3(${line(JOINED)}); }
/** What the five drawn pixels allow the past to be; so many of their spreads around them. */
vec3 allowed(vec3 old, float box, vec3 c, vec3 n, vec3 s, vec3 e, vec3 w) {
	vec3 middle = (c + n + s + e + w) * 0.2;
	vec3 spread = (c * c + n * n + s * s + e * e + w * w) * 0.2 - middle * middle;
	vec3 off = (old - middle) / (box * sqrt(max(spread, 0.0)) + ${GRAIN});
	return middle + (old - middle) / max(max(abs(off.x), max(abs(off.y), abs(off.z))), 1.0);
}`;
