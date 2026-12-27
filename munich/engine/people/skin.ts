// What people are made of, close up: skin, hair and cloth, painted and shaped by formulas.
import { HEM } from './models/head';

/** Faces, seams and folds: nothing a texture would be worth, but a face without eyes is a doll. */
export const SKIN = /* glsl */ `
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
/** Metres the surface stands out here: strands and folds, filled while the colour is found. */
float standsOut = 0.0;
float inOval(vec2 p, vec2 at, vec2 size) {
	vec2 d = (p - at) / size;
	return 1.0 - smoothstep(0.75, 1.15, dot(d, d));
}
vec3 facePaint(vec3 skin, vec3 r) {
	vec2 side = vec2(abs(r.x), r.y);
	float front = smoothstep(-0.055, -0.075, r.z);
	vec3 c = skin;
	c *= 1.0 - 0.28 * front * inOval(side, vec2(0.031, 1.655), vec2(0.021, 0.013));
	c = mix(c, vec3(0.62, 0.6, 0.57), front * inOval(side, vec2(0.031, 1.653), vec2(0.0125, 0.0055)));
	c = mix(c, vec3(0.03, 0.022, 0.018), front * inOval(side, vec2(0.0305, 1.653), vec2(0.0058, 0.0058)));
	c = mix(c, vec3(0.03, 0.02, 0.016), 0.75 * front * inOval(side, vec2(0.032, 1.6595), vec2(0.0145, 0.0022)));
	c = mix(c, skin * vec3(0.3, 0.24, 0.2), 0.8 * front * inOval(side, vec2(0.033, 1.677), vec2(0.018, 0.0034)));
	c = mix(c, skin * vec3(0.78, 0.42, 0.4), 0.85 * front * inOval(side, vec2(0.0, 1.5905), vec2(0.024, 0.0065)));
	c = mix(c, skin * 0.3, 0.7 * front * inOval(side, vec2(0.0, 1.5915), vec2(0.021, 0.0013)));
	c = mix(c, skin * vec3(1.05, 0.78, 0.74), 0.35 * front * inOval(side, vec2(0.045, 1.622), vec2(0.022, 0.02)));
	return c * (1.0 - 0.4 * smoothstep(1.552, 1.52, r.y) * step(1.4, r.y));
}
vec3 clothPaint(vec3 cloth, vec3 r, float paint, float seed) {
	float weave = cityNoise(r.xy * vec2(60.0, 24.0) + r.z * 40.0);
	float folds = cityNoise(vec2(r.x * 26.0 + r.z * 12.0, r.y * 9.0));
	cloth *= 0.86 + 0.14 * weave + 0.2 * (folds - 0.5);
	if (paint > 11.5) {
		// Lapels: open to a point above the waist, with a darker edge.
		float gap = (r.y - 1.2) * 0.2 - abs(r.x);
		float front = step(r.z, -0.03) * step(1.2, r.y);
		cloth = mix(cloth, vUnder * (0.8 + 0.2 * weave), front * smoothstep(0.0, 0.004, gap));
		cloth *= 1.0 - 0.45 * front * (1.0 - smoothstep(0.0, 0.007, abs(gap)));
		cloth *= 1.0 - 0.35 * step(r.y, 1.2) * step(r.z, -0.06) * (1.0 - smoothstep(0.002, 0.006, abs(r.x)));
	} else if (paint < 2.5) {
		if (seed > 0.86) cloth *= mix(1.0, 0.45, step(0.5, fract(r.y * 26.0)));
		// The seam or zip down the front.
		cloth *= 1.0 - 0.4 * (1.0 - smoothstep(0.002, 0.006, abs(r.x))) * step(r.z, -0.06) * step(abs(r.x), 0.05);
	} else if (paint < 3.5) {
		cloth *= 1.0 - 0.25 * smoothstep(0.1, 0.03, r.y);
	}
	return cloth;
}
/** One layer of strands, \`many\` to a radian; it fades before it gets finer than the picture. */
float strands(float around, float down, float many, float px) {
	return (cityNoise(vec2(around * many, down * 7.0 + many)) - 0.5) * (1.0 - smoothstep(0.25, 0.9, px * many));
}
/** Hair falls from the crown in locks that part and wander, each strand with its own tone. */
vec3 hairPaint(vec3 hair, vec3 r, float px, float edge) {
	float around = atan(r.x, r.z);
	// Locks: strands lean towards each other, more the longer they hang.
	around += (cityNoise(vec2(around * 7.0, r.y * 16.0 + vSeed * 40.0)) - 0.5) * 0.16;
	float locks = strands(around, r.y, 14.0, px), fine = strands(around, r.y, 70.0, px),
		single = strands(around, r.y, 260.0, px);
	standsOut = locks * 0.0035 + fine * 0.0012 + single * 0.0004;
	// Frayed at its lower edge, each lock as long as it likes, and thin against the light.
	float hem = clamp((1.0 - vShade) / ${(1 - HEM).toFixed(2)}, 0.0, 1.0);
	float longer = 0.5 + locks * 0.55 + fine * 0.6 + single * 0.3;
	if (hem > 0.3 + 0.75 * longer) discard;
	if (edge < 0.3 * (0.5 - fine - single)) discard;
	return hair * (0.92 + 0.5 * locks + 0.55 * fine + 0.6 * single) * mix(1.0, 0.78, hem);
}
/** Cloth hangs in long folds that run down, and pulls into short ones across at waist and elbow. */
float foldsOf(vec3 r) {
	float along = r.x * 24.0 + r.z * 17.0;
	float hang = cityNoise(vec2(along + 2.0 * cityNoise(r.xy * 9.0 + vSeed * 17.0), r.y * 5.0));
	float pull = cityNoise(vec2(r.y * 34.0 + 3.0 * cityNoise(r.zy * 11.0), along * 0.35 + vSeed * 9.0));
	float waist = 1.0 - smoothstep(0.0, 0.16, abs(r.y - 1.03));
	return (hang - 0.5) * 0.012 + (pull - 0.5) * (0.002 + 0.007 * waist);
}
/** Turns the normal by how \`standsOut\` changes from pixel to pixel, without a texture. */
vec3 shaped(vec3 n) {
	vec3 across = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
	vec3 a = cross(up, n), b = cross(n, across);
	float area = dot(across, a);
	vec3 lean = sign(area) * (dFdx(standsOut) * a + dFdy(standsOut) * b);
	// No fold is steeper than cloth can lie, whatever a pixel at the rim of a body says.
	float most = abs(area) * 0.9;
	lean *= min(1.0, most / max(length(lean), 1e-12));
	return normalize(max(abs(area), 1e-12) * n - lean);
}
`;
export const COLOUR = /* glsl */ `
	vec3 cloth = vTint;
	float personPx = max(length(fwidth(vRest)), 1e-5);
	float shadeHere = vShade;
	if (vPaint < 0.5) {
		cloth = vRest.y > 1.4 ? facePaint(vTint, vRest) : vTint;
		// Skin is never one colour: blood under it, and pores where one stands near enough.
		float blotch = cityNoise(vRest.xy * 55.0 + vRest.z * 40.0 + vSeed * 30.0) - 0.5;
		float pores = (cityNoise(vRest.xy * 900.0 + vRest.z * 700.0) - 0.5) * (1.0 - smoothstep(0.3, 0.9, personPx * 900.0));
		cloth *= 1.0 + vec3(0.05, 0.13, 0.12) * blotch + 0.12 * pores;
		standsOut = pores * 0.00025;
	} else if (vPaint < 1.5) {
		cloth = hairPaint(vTint, vRest, personPx / max(length(vRest.xz), 0.03),
			abs(dot(normalize(vNormal), normalize(vViewPosition))));
		shadeHere = 1.0;
	} else if (vPaint < 7.5 || vPaint > 11.5) {
		cloth = clothPaint(vTint, vRest, vPaint, vSeed);
		standsOut = foldsOf(vRest) * (1.0 - smoothstep(0.006, 0.02, personPx));
	}
	diffuseColor.rgb = cloth * shadeHere;
`;
export const ROUGH = /* glsl */ `
	roughnessFactor = vPaint < 0.5 ? 0.56 : vPaint < 1.5 ? 0.42 : vPaint > 8.5 && vPaint < 11.5 ? 0.35 : vPaint > 3.5 && vPaint < 4.5 ? 0.5 : 0.9;
`;
/** After three.js knows the normal. */
export const RELIEF = 'normal = shaped(normal);';
