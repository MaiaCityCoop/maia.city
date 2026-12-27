// The scalp of those whose hair has gone, or who shave or clip it: the skin itself draws the line
// where hair begins, further back than the head has it, and single short hairs instead of locks.
import { STRAND } from '../measured/hair-grow';
import { BARE, THIN } from '../measured/hair-more';
import { SCALPED } from '../models/paint';

const n = (v: number) => v.toFixed(4);
const kinds = Object.values(THIN);
/** Asks one number of whichever kind it is. */
const of = (what: (k: (typeof kinds)[number]) => number) =>
	kinds.map((k, i) => (i < kinds.length - 1 ? `kind == ${i + 1} ? ` : '') + n(what(k))).join(' : ');

/** Needs strands.glsl.ts (rooted) and flesh3() before it. */
export const BALD = /* glsl */ `
/** How much of an ear the skin is here; before the ears the same mark stands for lips and brows. */
float earMark(vec2 lock, vec3 r) { return abs(r.x) > 0.058 && r.z > -0.05 ? lock.x : 0.0; }
/** The ear alone, without the first triangles of the scalp. */
float bareEar(vec2 lock, vec3 r) { return smoothstep(0.979, 0.997, earMark(lock, r)); }
/** The field of the scalp without the ears: they have none of it, and pull it down round about. */
float scalpHere(vec2 lock, vec3 r) {
	float ear = earMark(lock, r);
	// Over the ear and behind its upper half hair comes down to the rim of it.
	return max(min(lock.y / max(1.0 - ear, 0.04), 1.0), smoothstep(0.6, 0.9, ear) * smoothstep(1.65, 1.659, r.y));
}
int thinKind() { return (vCode / ${SCALPED}) % 8; }
/** Metres inside the line where hair begins. The same as left() in measured/hair-old.ts. */
float leftOf(float scalp, vec3 r, int kind) {
	float inside = (scalp - 0.5) * ${n(BARE.field)}, front = ${of((k) => k.front)}, crown = ${of((k) => k.crown)};
	float rim = ${n(BARE.rim)} - 0.012 * smoothstep(0.03, 0.09, r.z) - 0.006 * (1.0 - smoothstep(-0.05, 0.0, r.z));
	if (front > 0.1) return min(inside, (rim - r.y) * 1.1);
	float ahead = 1.0 - smoothstep(-0.03, 0.03, r.z), aside = (abs(r.x) - 0.05) / 0.02;
	float temple = exp(-aside * aside) * ahead * smoothstep(1.69, 1.715, r.y);
	float line = inside - front * ahead - (${of((k) => k.temples)}) * temple;
	float spot = length(vec3(r.x, (r.y - ${n(BARE.crown[1])}) * 0.7, r.z - ${n(BARE.crown[2])})) - crown;
	return crown > 0.0 ? min(line, spot) : line;
}
/** Hair of a millimetre or three: dots near, a shade from further off. */
vec3 clipped(vec3 c, vec3 r, vec3 hair, float inside, float much, bool man, float px) {
	float near = 1.0 - smoothstep(0.0005, 0.0016, px);
	float uneven = 0.008 * (flesh3(r * 90.0 + vSeed * 30.0) - 0.5) + 0.004 * (flesh3(r * 420.0) - 0.5);
	float burn = min(min(r.z + 0.04, 1.2 * (r.y - 1.645)), min(4.0 * (-0.011 - r.z), 0.4 * (abs(r.x) - 0.052)));
	float grows = max(smoothstep(-0.007, 0.014, inside + uneven), man ? 0.7 * smoothstep(-0.004, 0.01, min(burn, r.y > ${n(BARE.rim - 0.03)} && inside < 0.0 && much < 0.5 ? 1.3 * (${n(BARE.rim)} - r.y) : burn) + uneven) : 0.0);
	if (grows <= 0.0) return c;
	float dots = mix(0.5, smoothstep(0.3, 0.7, flesh3(r * vec3(1700.0, 1100.0, 1700.0))), near);
	float full = clamp(much * grows * (0.7 + 0.6 * dots), 0.0, 0.95);
	gloss = mix(gloss, 0.7, full);
	fleshy *= 1.0 - 0.8 * full;
	return mix(c, hair * (0.8 + 0.4 * dots) + 0.003, full);
}
/** Grey is a mixture: dark locks and white ones, whitest over the ears. */
vec3 pepper(vec3 hair, vec3 r, float px) {
	float light = dot(hair, vec3(0.3333)), most = max(max(hair.r, hair.g), hair.b);
	float grey = smoothstep(0.42, 0.2, (most - min(min(hair.r, hair.g), hair.b)) / max(most, 1e-4)) * smoothstep(0.05, 0.09, light);
	if (grey <= 0.0) return hair;
	// The closed layer under the tufts has the middle of them all, or grey heads would darken further off.
	bool layer = (vCode / ${STRAND.under}) % 2 == 1 && vCode / ${STRAND.id} < 32;
	// From some metres on the locks are few and broad: there each has the middle as well.
	float single = layer ? 0.0 : 1.0 - 0.85 * smoothstep(0.0011, 0.0024, px);
	float own = mix(0.55, fract(float(vCode / 16) * 0.61803 + vSeed * 9.1), single);
	float sides = smoothstep(0.045, 0.068, abs(r.x)) * smoothstep(0.05, 0.0, r.z);
	float white = smoothstep(0.15, 0.75, own + 0.45 * sides + 1.2 * (light - 0.3));
	return hair * mix(1.0, mix(0.45, 1.18, white), grey);
}
vec3 scalpPaint(vec3 c, vec3 r, vec3 hair, float scalp, bool man, float px) {
	int kind = thinKind();
	if (kind == 0) return rooted(c, r, hair, scalp, man, px);
	float inside = leftOf(scalp, r, kind);
	if (kind > 2) return clipped(c, r, hair, inside, ${of((k) => k.roots)}, man, px);
	// Thin hair shows the skin between; over the wreath no sideburn goes on.
	// Between hairs it is dark, as light hardly comes back out.
	c = mix(c, min(c, c * clamp(hair * 3.0 + 0.12, 0.0, 1.0)), smoothstep(0.003, 0.016, inside));
	hair *= 1.0 + 0.4 * smoothstep(0.08, 0.35, hair.g);
	vec3 at = kind == 1 ? vec3(r.x * mix(1.0, 0.5, smoothstep(1.685, 1.7, r.y)), r.yz) : r;
	return mix(c, rooted(c, at, hair, inside / ${n(BARE.field)} + 0.5, man, px), kind == 1 ? 0.95 : mix(0.95, 0.75, smoothstep(1.71, 1.75, r.y)));
}
`;
