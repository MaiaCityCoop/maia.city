// The scalp of those whose hair has gone, or who shave or clip it: the skin itself draws the line
// where hair begins, further back than the head has it, and single short hairs instead of locks.
import { STRAND } from '../measured/hair-grow';
import { CARD } from '../measured/hair-locks';
import { BARE, THIN } from '../measured/hair-more';
import { LOWER } from '../measured/hair-scalp';
import { SCALPED } from '../models/paint';

const { nape } = LOWER;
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
float bell_(float v, float at, float wide) { v = (v - at) / wide; return exp(-v * v); }
/** The field of the scalp without the ears: they have none of it, and pull it down round about. */
float scalpHere(vec2 lock, vec3 r) {
	float ear = earMark(lock, r);
	// Lower than on the measured head, as in measured/hair-scalp.ts: at the nape.
	float nape = bell_(abs(r.x), ${n(nape.side)}, ${n(nape.wide)}) * smoothstep(${n(nape.back[0])}, ${n(nape.back[1])}, r.z) * (1.0 - smoothstep(${n(nape.up[0])}, ${n(nape.up[1])}, r.y));
	float field = lock.y / max(1.0 - ear, 0.04);
	// Round the ear the triangles are large: there a drawn line ends the hair.
	if (abs(r.x) > 0.055 && r.z > -0.05 && r.z < 0.034) return min(field + 0.15, 0.5 + (r.y - 1.664 - 1.7 * max(-0.012 - r.z, 0.0)) / ${n(BARE.field)});
	return min(field + ${n(nape.much)} * nape, 1.0);
}
int thinKind() { return (vCode / ${SCALPED}) % 8; }
/** Metres inside the line where hair begins. The same as left() in measured/hair-old.ts. */
float leftOf(float scalp, vec3 r, int kind) {
	float inside = (scalp - 0.5) * ${n(BARE.field)}, front = ${of((k) => k.front)}, crown = ${of((k) => k.crown)};
	float rim = ${n(BARE.rim)} - 0.012 * smoothstep(0.03, 0.09, r.z) - 0.03 * (1.0 - smoothstep(-0.04, 0.02, r.z));
	float wavers = 0.007 * sin(r.x * 78.0 + 1.0) + 0.004 * sin(r.x * 171.0 + r.z * 60.0);
	if (front > 0.1) return min(inside, (rim + wavers - r.y) * 0.75);
	float ahead = 1.0 - smoothstep(-0.03, 0.03, r.z), aside = (abs(r.x) - 0.05) / 0.02;
	float temple = exp(-aside * aside) * ahead * smoothstep(1.665, 1.71, r.y);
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
	// The ground and the cards have the middle of them all, each only a little off it: which single
	// hairs are white says the picture (greyed), or grey heads would be patched like a cat.
	bool layer = (vCode / ${STRAND.under}) % 2 == 1;
	float own = 0.55 + (layer ? 0.0 : 0.12 * (fract(float(vCode / ${CARD.tone}) * 0.61803 + vSeed * 9.1) - 0.5));
	float sides = smoothstep(0.045, 0.068, abs(r.x)) * smoothstep(0.05, 0.0, r.z);
	float white = smoothstep(0.15, 0.75, own + 0.45 * sides + 1.2 * (light - 0.3));
	return hair * mix(1.0, mix(0.45, 1.18, white), grey);
}
vec3 scalpPaint(vec3 c, vec3 r, vec3 hair, float scalp, bool man, float px) {
	int kind = thinKind();
	if (kind == 0) return rooted(c, r, hair, scalp, man ? 0.72 : 0.2, px);
	float inside = leftOf(scalp, r, kind);
	if (kind > 2) return clipped(c, r, hair, inside, ${of((k) => k.roots)}, man, px);
	// Thin hair shows the skin between; where it has gone from the temples no sideburn goes on.
	// Between hairs it is dark, as light hardly comes back out.
	c = mix(c, min(c, c * clamp(hair * 3.0 + 0.12, 0.0, 1.0)), smoothstep(0.003, 0.016, inside));
	hair *= 1.0 + 0.4 * smoothstep(0.08, 0.35, hair.g);
	return mix(c, rooted(c, r, hair, (inside - (kind == 1 ? 0.004 : 0.01)) / ${n(BARE.field)} + 0.5, 0.0, px), kind == 1 ? 0.95 : mix(0.95, 0.75, smoothstep(1.71, 1.75, r.y)));
}
`;
