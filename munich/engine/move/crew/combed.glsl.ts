// Hair under the lamps and windows of a car. In the street the people's own code lets the sun and
// the sky run over it as a band (people/look/hair.glsl.ts); a room has its own lights and throws
// that away, so here the same band is asked of whatever light the room has. Without it black hair
// is a hole in the picture. And one sits a metre from a stranger's hairline, so that is thinned out.
import { COMB_MARK, FACE_MARK } from '../../people/models/paint';
import { HEM } from '../../people/models/volume';
import { DARK } from '../../people/skin';

/** Needs what people/skin.ts leaves behind, by these names. */
export const NEEDS = [
	'float hairy',
	'bool isTuft()',
	'float fleshy',
	'vec2 acrossLean',
	'skyHere = 1.0',
	'float beardAt(vec2 side,',
	'float lipsAt(vec3 r,',
	'vec3 templed(vec3 c, vec3 r, vec3 hair, bool man, float px)'
];
export const COMBED = /* glsl */ `
/** Which way the strands run here, along the surface, in the frame of the eye. */
vec3 strandHere(vec3 n) {
	vec3 stepX = dFdx(-vViewPosition), stepY = dFdy(-vViewPosition);
	vec3 lean = cross(n, acrossLean.x * cross(stepY, n) + acrossLean.y * cross(n, stepX));
	return lean / max(length(lean), 1e-12);
}
/** What strands throw of a light that comes from \`to\` at who looks from \`seen\`: a narrow band as
 * pale as the lamp, and beside it a broad one that has been through the hair and has its colour. */
vec3 combed(vec3 strand, vec3 n, vec3 seen, vec3 to, vec3 hair) {
	float a = dot(strand, normalize(seen + to)), b = a + 0.13;
	float faces = smoothstep(-0.25, 0.55, dot(n, to));
	return faces * (0.075 * pow(max(1.0 - a * a, 0.0), 18.0)
		+ 0.5 * pow(max(1.0 - b * b, 0.0), 7.0) * (hair + 0.016));
}
/** What a head sends back of one light: strands their band, skin a soft gleam. On dark skin that
 * gleam is most of what one sees of a face. */
vec3 gleam(vec3 strand, vec3 n, vec3 seen, vec3 to, vec3 c) {
	float moist = 0.07 * pow(max(dot(n, normalize(seen + to)), 0.0), 11.0) * smoothstep(-0.1, 0.6, dot(n, to));
	return hairy > 0.02 ? combed(strand, n, seen, to, c) * hairy : vec3(moist * fleshy);
}
/** The darkest cloth and hair send back more than their colour says: fibres stand off them. */
float darkGives(vec3 c) {
	return 1.0 + ${(DARK.most * 0.62).toFixed(3)} * (1.0 - smoothstep(${DARK.from.toFixed(3)},
		${DARK.to.toFixed(3)}, dot(c, vec3(0.3, 0.59, 0.11))));
}
/** A measured head has its lips, its brows and its hairline elsewhere, and paints them itself. */
bool grownHead() { return vPaint < 0.9 && (vCode / ${FACE_MARK.measured}) % 2 == 0; }
/** 1 on a full beard, thinner towards its rim, and 0 on all other skin. */
float beardHere() {
	float kind = fract(vSeed * 7.31);
	if (!grownHead() || kind < 0.78 || (vCode / ${FACE_MARK.man}) % 2 == 0) return 0.0;
	if (vRest.y < 1.5 || vRest.y > 1.64) return 0.0;
	vec2 side = vec2(abs(vRest.x), vRest.y);
	float line = 0.0, high = 0.0;
	float at = beardAt(side, vRest.z) * (1.0 - lipsAt(vRest, 0.0004, true, line, high));
	if (kind > 0.92) at *= smoothstep(0.046, 0.022, side.x + 0.5 * max(1.56 - side.y, 0.0));
	return at;
}
/** The rim of a beard, and of the hair before the ears, on the skin. */
vec3 thinOnSkin(vec3 c, float beard, float near) {
	if (beard > 0.0) {
		float hairs = cityNoise(vec2(atan(vRest.x, -vRest.z) * 88.0, vRest.y * 150.0)) - 0.5;
		float grows = smoothstep(0.3, 1.0, beard + 0.42 * hairs * mix(0.35, 1.0, near));
		// The skin of a chin is seen through a beard that is a finger long.
		vec3 skin = mix(c, vTint * vec3(0.86, 0.84, 0.84), smoothstep(0.02, 0.35, beard));
		return mix(skin, c, min(grows, 0.9));
	}
	if (!grownHead() || vRest.y < 1.6 || abs(vRest.x) < 0.04) return c;
	// As far ahead and down as people/look/face.glsl.ts lets hair grow at the temples, but softer.
	bool man = (vCode / ${FACE_MARK.man}) % 2 == 1;
	float ends = man ? mix(1.63, 1.66, fract(vSeed * 41.3)) : 1.664;
	float ahead = vRest.z + 0.021 + 0.62 * max(vRest.y - 1.668, 0.0);
	float there = smoothstep(-0.024, -0.016, ahead) * (1.0 - smoothstep(0.012, 0.02, vRest.z))
		* smoothstep(ends - 0.016, ends - 0.008, vRest.y) * smoothstep(0.04, 0.046, abs(vRest.x));
	float hairs = 0.014 * (cityNoise(vec2(vRest.z * 900.0, vRest.y * 160.0)) - 0.5) * near;
	float grows = smoothstep(-0.012, 0.018, ahead + hairs) * smoothstep(0.045, 0.06, abs(vRest.x) + hairs)
		* smoothstep(ends - 0.004, ends + 0.03, vRest.y + hairs);
	return mix(c, mix(vTint * 0.96, vUnder * 0.8 + 0.003, (man ? 0.85 : 0.5) * grows), there);
}
/**
 * Hair and beards thin out into the skin over a finger's breadth: first single hairs, then fewer,
 * then none. Cut off at a line, however ragged, they are a cap and a piece of felt.
 */
vec3 thinnedOut(vec3 c, float beard) {
	float px = max(length(fwidth(vRest)), 1e-5), near = 1.0 - smoothstep(0.0007, 0.0024, px);
	if (vPaint < 0.9) return thinOnSkin(c, beard, near);
	// Measured hair is cut into strands and thins out by itself (people/look/strands.glsl.ts).
	if (hairy < 0.5 || isTuft()) return c;
	float hem = clamp((1.0 - vShade) / ${(1 - HEM).toFixed(2)}, 0.0, 1.0);
	// What lies on the shoulders ends strand by strand, each at its own height.
	float ends = cityNoise(vec2(atan(vRest.x, vRest.z + 0.02) * 95.0, vRest.y * 14.0));
	if (vRest.y < 1.56 && hem > mix(0.55, 0.05 + ends, near)) discard;
	float hairs = cityNoise(vec2((vRest.x + vRest.z) * 1100.0, vRest.y * 170.0)) - 0.5;
	float thin = smoothstep(0.06, 0.62, hem + 0.3 * hairs * near * smoothstep(0.0, 0.2, hem));
	// Before the ears it does not end: there the skin has its own short hair.
	int kind = (vCode / ${COMB_MARK.kind}) % 8;
	bool short_ = kind == 1 || kind == 3 || kind == 4;
	vec3 skin = templed(vUnder * vec3(0.9, 0.87, 0.86), vRest, vTint, short_, px);
	// Shorn sides thin out slowly: there it stays stubble.
	float steep = clamp(fwidth(hem) / px / 50.0, 0.0, 1.0);
	thin *= mix(0.5, 0.94, steep) * smoothstep(1.53, 1.6, vRest.y);
	// What shows is skin: it has no band of light, and lies as deep as the forehead beside it.
	hairy = 1.0 - thin;
	skyHere = mix(skyHere, 0.7, thin);
	return mix(c, skin, thin);
}
/** Hollows, between arm and ribs, see less of a room as well; but the chest lights the chin. */
float openHere(vec3 round) {
	float chin = smoothstep(1.45, 1.5, vRest.y) * smoothstep(1.64, 1.58, vRest.y);
	return (0.4 + 0.6 * skyHere) * (1.0 + 0.7 * chin * smoothstep(0.1, 0.8, -round.y));
}
`;
