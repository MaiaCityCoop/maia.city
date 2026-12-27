// Hair, near by: the cap is parted into strands, and every ribbon on it is cut into some that end
// where they like. Further off the cuts fade before they are finer than the picture.
import { HEM } from '../models/hair';

export const HAIR = /* glsl */ `
/** One layer of strands; it fades before it gets finer than the picture. */
float strands(vec2 at, float px) {
	return (cityNoise(at) - 0.5) * (1.0 - smoothstep(0.35, 1.1, px));
}
vec3 greyed(vec3 hair, float strand) {
	// Grey hair is white and dark hair side by side.
	float grey = 1.0 - smoothstep(0.02, 0.09, max(hair.r - hair.b, 0.0) / max(hair.r, 0.01) * 0.3);
	float pale = step(0.08, hair.r) * grey;
	return hair * mix(1.0, 0.72 + 0.9 * step(0.0, strand), pale * 0.7);
}
/** A ribbon: across it \`vLock.x\`, along it \`vLock.y\`. */
vec3 lockPaint(vec3 hair, vec3 r) {
	float u = vLock.x * 2.0 - 1.0, v = vLock.y, id = vLock.z;
	float px = fwidth(vLock.x) + 1e-4;
	float lean = 0.5 * (cityNoise(vec2(id * 3.1, v * 4.0)) - 0.5);
	float wide = strands(vec2((u + lean) * 3.2 + id * 7.7, v * 2.2 + id), px * 6.0);
	float fine = strands(vec2((u + lean) * 13.0 + id * 3.3, v * 3.5 + id), px * 26.0);
	float ends = 0.84 + 0.5 * wide + 0.35 * fine;
	if (v > ends && px < 0.5) discard;
	if (abs(u) > 0.86 + 0.7 * wide + 0.35 * fine - 0.18 * v) discard;
	standsOut = (1.0 - u * u) * 0.0015 + wide * 0.0022 + fine * 0.0009;
	float tone = 0.91 + 0.18 * cityHash(vec2(id, 3.0));
	float deep = mix(0.72, 1.06, smoothstep(0.0, 0.45, v));
	return greyed(hair, fine + wide * 0.5) * tone * deep * (1.0 + 0.5 * wide + 0.6 * fine);
}
/** The cap under the ribbons: it falls from the crown, and thins to skin at its lower edge. */
vec3 capPaint(vec3 hair, vec3 r, float px) {
	// Metres across the strands: round the head at its sides, from front to back on top of it.
	float around = atan(r.x, -r.z + 0.006) * 0.085;
	float top = smoothstep(1.715, 1.748, r.y);
	vec2 at = mix(vec2(around, r.y), vec2(r.z, abs(r.x)), top);
	at.x += (cityNoise(vec2(at.x * 80.0, at.y * 16.0 + vSeed * 40.0)) - 0.5) * 0.013;
	float locks = strands(at * vec2(165.0, 7.0), px * 165.0);
	float fine = strands(at * vec2(700.0, 12.0), px * 700.0);
	float single = strands(at * vec2(2300.0, 20.0), px * 2300.0);
	standsOut = locks * 0.003 + fine * 0.0012 + single * 0.0004;
	float hem = clamp((1.0 - vShade) / ${(1 - HEM).toFixed(2)}, 0.0, 1.0);
	// Single hairs before the line, more and more of them, then skin no longer shows.
	if (hem > 0.6 + 0.3 * locks + 0.9 * fine + 1.1 * single) discard;
	vec3 c = greyed(hair, fine) * (0.78 + 0.35 * locks + 0.4 * fine + 0.45 * single);
	return mix(c, mix(c, vUnder, 0.45), smoothstep(0.25, 0.75, hem));
}
`;
