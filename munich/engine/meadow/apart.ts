// The patch picture is small and repeats. Read at the size of a hand it would lie on a lawn in rows
// like a knitted jumper, so there it is read twice, turned and at another size, and the two take
// turns in lumps: no spot of the lawn finds itself again a step further on.

/** The second reading: how much larger, turned by which cosine and sine, moved by how much. */
export const SECOND = { wider: 1.37, turn: [0.62, 0.7846] as const, off: 0.37 };
/** The lumps in which the two take turns, times the size of the first. */
const TURNS = 7.3;
const EDGE = [0.42, 0.58] as const;

type Read = (u: number, v: number, channel: 0 | 1 | 2 | 3) => number;

/** One channel at p metres, for whoever has to know it without a graphics card. */
export function apart(read: Read, x: number, z: number, size: number, channel: 0 | 1 | 2 | 3) {
	const t = (read(x / (size * TURNS), z / (size * TURNS), 1) - EDGE[0]) / (EDGE[1] - EDGE[0]);
	const c = Math.min(Math.max(t, 0), 1);
	const which = c * c * (3 - 2 * c);
	const { wider, turn, off } = SECOND;
	const far = size * wider;
	const u = (turn[0] * x - turn[1] * z) / far + off;
	const v = (turn[1] * x + turn[0] * z) / far + off;
	return read(x / size, z / size, channel) * (1 - which) + read(u, v, channel) * which;
}

const f = (v: number) => v.toFixed(4);
/** The same in GLSL; needs PATCH(at). The first reading is turned by the caller. */
export const APART_GLSL = /* glsl */ `
vec4 patchApart(vec2 p, float size) {
	float which = smoothstep(${f(EDGE[0])}, ${f(EDGE[1])}, PATCH(p / (size * ${f(TURNS)})).g);
	vec2 far = mat2(${f(SECOND.turn[0])}, ${f(SECOND.turn[1])}, ${f(-SECOND.turn[1])}, ${f(SECOND.turn[0])}) * p
		/ (size * ${f(SECOND.wider)}) + ${f(SECOND.off)};
	return mix(PATCH(p / size), PATCH(far), which);
}
`;
