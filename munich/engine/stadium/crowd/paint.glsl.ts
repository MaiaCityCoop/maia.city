// How spectators catch the light: cloth, skin and hair are the city's own code; here are the
// stadium's things, the shade that people packed together throw on each other's legs, the roof over
// them and the lamps of the four masts.
import { MARKS, PAINT } from '../../people/models/paint';
import { COLOUR as CITY } from '../../people/skin';
import { PAINTS, WEARS } from './fan.glsl';

/** What a corner is painted with, from the row of whoever wears it. */
export const PAINT_OF = /* glsl */ `
vec3 unpacked(float number) {
	int c = int(number);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
vec3 paintOf(int id, int paint) {
	if (paint == 8) return vec3(0.022);
	if (paint == 9) return vec3(0.42, 0.43, 0.45);
	if (paint == 10) return vec3(0.8);
	if (paint == 11) return vec3(0.05, 0.07, 0.1);
	if (paint == 13) return vec3(0.6, 0.57, 0.54);
	if (paint == 12) paint = 2;
	// Scarf, flag and drum have the colour of the bag that nobody brings in here.
	if (paint > 13) paint = 6;
	return unpacked(row(id, 3 + paint / 4)[paint % 4]);
}`;

/** The last line of the city's full beard, as it stands in people/look/face.glsl.ts. */
export const BEARD =
	'return mix(c, (hair * 0.9 + 0.008) * (0.6 + 0.8 * bristle + 0.5 * tuft), mix(0.7, 0.93, fine_) * full);';
/**
 * Beards from a few rows away: the sun gets between the hairs and skin shows through, thinnest where
 * a beard ends on cheek and neck. Without that a dark one is a black block beside the chin.
 */
export const shaved = (skin: string): string =>
	skin.replace(
		BEARD,
		`float thinOut = smoothstep(0.12, 0.9, at);
	vec3 lit = mix(hair * 1.1 + 0.016, c * vec3(0.5, 0.44, 0.4), 0.34);
	return mix(c, lit * (0.6 + 0.8 * bristle + 0.5 * tuft), mix(0.62, 0.85, fine_) * full * mix(0.1, 1.0, thinOut));`
	);

export const HEAD = /* glsl */ `
/** Metres over the floor of the row, share of the sky, what is worn, red or blue. */
varying vec4 vStand;
uniform float uFlood;
float glowing = 0.0;
/** Bars of a knitted scarf and of a flag: 0 colour, 1 white. */
float bars(float u, float many, float px) {
	float s = u * many, soft = clamp(px * many * 1.2, 0.02, 0.5);
	return smoothstep(0.5 - soft, 0.5 + soft, abs(fract(s) - 0.5) * 2.0);
}
vec3 stadiumPaint(vec3 tint, vec3 r, out float shine) {
	// A whole number may arrive a hair too small: a vest would become a phone.
	float number = vPaint + 0.004;
	int paint = int(number);
	float u = (fract(number) - 0.024) / 0.46, px = max(fwidth(u), 1e-5);
	shine = 0.92;
	vec3 white = vec3(0.78, 0.79, 0.8);
	if (paint == ${PAINTS.scarf}) {
		float kind = fract(vSeed * 57.3), white_;
		if (kind < 0.5) white_ = bars(u, 5.0 + floor(kind * 14.0), px);
		else if (kind < 0.72) white_ = step(0.5, fract(u * 2.0));
		else if (kind < 0.9) white_ = bars(u, 3.0, px) * bars(u, 24.0, px);
		else white_ = 0.0;
		float knit = cityNoise(vec2(u * 420.0, r.y * 300.0)) * smoothstep(0.004, 0.0008, px);
		standsOut = knit * 0.0008;
		return mix(tint, white, white_) * (0.86 + 0.2 * knit);
	}
	if (paint == ${PAINTS.cup}) {
		shine = 0.16;
		vec3 beer = mix(vec3(0.42, 0.2, 0.03), vec3(0.62, 0.36, 0.07), u);
		return u < 0.05 ? white * 0.6 : u < 0.72 ? beer : u < 0.84 ? vec3(0.82, 0.79, 0.7) : vec3(0.5, 0.52, 0.52);
	}
	if (paint == ${PAINTS.phone}) {
		shine = 0.18;
		if (u < 0.5) return vec3(0.018);
		glowing = 1.0;
		float bright = fract(vSeed * 13.1);
		vec2 q = (r.xy - vec2(0.186, 0.745)) / vec2(0.033, 0.07);
		return max(abs(q.x), abs(q.y)) > 0.93 ? vec3(0.01) : bright < 0.5
			? mix(vec3(0.1, 0.2, 0.07), vec3(0.24, 0.3, 0.36), smoothstep(0.05, 0.12, q.y))
			: vec3(0.36, 0.39, 0.42) * (0.6 + 0.6 * step(0.35, fract(q.y * 4.0)));
	}
	if (paint == ${PAINTS.vest}) {
		float strip = step(abs(r.y - 1.06), 0.026) + step(abs(r.y - 1.2), 0.026) + step(abs(abs(r.x) - 0.1), 0.024) * step(1.2, r.y);
		return mix(vec3(0.62, 0.78, 0.03), vec3(0.6, 0.62, 0.64), min(strip, 1.0));
	}
	if (paint == ${PAINTS.drum}) {
		shine = 0.4;
		float around = atan(r.x, r.z + 0.42);
		return u > 0.94 ? vec3(0.7, 0.68, 0.62) : u < 0.07 || u > 0.88 ? vec3(0.45, 0.46, 0.48) : mix(tint, white, step(0.5, fract(around * 1.273)));
	}
	// Flags: stripes, bars or diamonds, never a crest.
	float across = r.x / 2.6, kind = fract(vSeed * 23.7), soft = clamp(fwidth(across) * 6.0, 0.004, 0.4);
	shine = 0.75;
	if (kind < 0.3) return mix(tint, white, smoothstep(0.5 - px, 0.5 + px, u));
	if (kind < 0.55) return mix(tint, white, bars(u, 3.0, px));
	if (kind < 0.8) {
		vec2 d = vec2(across * 5.0 + u * 3.0, across * 5.0 - u * 3.0);
		vec2 e = smoothstep(vec2(0.5 - soft * 2.0), vec2(0.5 + soft * 2.0), abs(fract(d) - 0.5) * 2.0);
		return mix(tint, white, e.x + e.y - 2.0 * e.x * e.y);
	}
	return mix(tint, white, step(0.33, across) * step(across, 0.66));
}`;
export const COLOUR = /* glsl */ `
	if (vPaint > 13.5) {
		diffuseColor.rgb = stadiumPaint(vTint, vRest, gloss);
		skyHere = 0.9;
	} else {
		${CITY}
		if ((int(vStand.z) & ${WEARS.poncho}) > 0 && vPaint > 1.9 && vPaint < 2.9) gloss = 0.24;
		if (int(vPaint) == ${PAINT.hair}) {
			// Some rows off, hair is one closed skin: the light between its strands is added here, or
			// every dark head is a black hole.
			float far_ = smoothstep(0.0009, 0.0028, length(fwidth(vRest)));
			diffuseColor.rgb = diffuseColor.rgb * mix(1.0, 1.5, far_) + vec3(0.016, 0.0125, 0.01) * far_;
		}
	}
	// In a full row hardly any light reaches the legs, and little a belly.
	skyHere *= mix(0.32, 1.0, smoothstep(0.25, 1.3, vStand.x));
`;
/** Less sky under a roof: before the masts are added, so theirs is not taken away twice. */
export const UNDER_ROOF = /* glsl */ `
	// Both roofs are open to the pitch, whose grass throws some of the day back under them.
	reflectedLight.indirectDiffuse *= mix(0.8, 1.0, vStand.y);
	reflectedLight.indirectSpecular *= vStand.y;
	// Cloth is no board: under the masts it keeps its colour instead of turning white.
	material.diffuseColor *= mix(1.0, 0.66, uFlood);
`;
/** A lit screen in somebody's hand. */
export const GLOW = /* glsl */ `
	totalEmissiveRadiance += diffuseColor.rgb * glowing * (0.35 + 1.4 * uFlood);
`;

export const PAINTED = /* glsl */ `
	vPaint = b.x;
	vTint = paintOf(id, int(b.x));
	vRest = a.xyz;
	vShade = b.w;
	vSeed = p.looks.x;
	int wears = int(p.looks.w);
	bool light = (wears & ${WEARS.light}) > 0;
	vUnder = paintOf(id, vPaint < 1.0 ? 1 : vPaint < 2.0 || (vPaint > 12.5 && vPaint < 13.5) || light ? 0 : 5);
	int code = int(fract(b.x) * ${MARKS}.0 + 0.5);
	vCode = code + (vPaint < 1.0 && (wears & ${WEARS.gloves}) > 0 ? 16384 : 0);
	vLock = lockOf(vPaint, code);
	int bone = int(b.y) % 32;
	vLimb = vec3(bone > 2 && bone < 9 ? 1.0 : bone > 8 && bone < 15 ? 2.0 : 0.0, bodyBend, light ? 1.0 : 0.0);
	vStand = vec4(place.y, p.sky, float(wears), 0.0);
`;
