// The shaders of the depth of field, in the order they are drawn (see focus.ts). "Small" is the
// picture at half its size; a cell is a square of eight small pixels.
import { READ } from '../render/quad';

/** Small pixels along one side of a cell. */
export const CELL = 8;

/** A pixel that is no number, or beyond all light, would grow into a whole disc of nothing. */
export const SANE = /* glsl */ `
vec3 sane(vec3 c) {
	return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : clamp(c, 0.0, 2000.0);
}
`;

const BLUR = /* glsl */ `
${READ}
${SANE}
uniform highp sampler2D tDepth;
/** Metres to what is sharp, the blur of what is endlessly far, and the most there is: small pixels. */
uniform vec3 uFocus;
uniform float uBright;
/** How far a point of light spreads: below 0 in front of what is sharp. */
float spread(float depth) {
	return clamp(uFocus.y * (1.0 - uFocus.x / metres(depth)), -uFocus.z, uFocus.z);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
/** The share of a light that is far brighter than a picture's white: it becomes a disc of its own. */
float over(vec3 c) { return max(1.0 - uBright / max(luma(c), 1e-6), 0.0); }
`;

/**
 * For each cell: how far what is in front of the focus spreads out of it, which share of it is
 * bright and whether that is out of focus, and in a second picture its mean light.
 */
export const CELLS = /* glsl */ `
layout(location = 0) out vec4 oCell;
layout(location = 1) out vec4 oLight;
${BLUR}
uniform sampler2D tColour;
uniform vec2 uPixel;
void main() {
	ivec2 base = ivec2(gl_FragCoord.xy) * ${CELL * 2}, last = textureSize(tDepth, 0) - 1;
	float near = 0.0, bright = 0.0, soft = 0.0;
	vec3 light = vec3(0.0);
	for (int y = 0; y < ${CELL}; y++)
		for (int x = 0; x < ${CELL}; x++) {
			ivec2 p = min(base + ivec2(x, y) * 2, last);
			float wide = spread(texelFetch(tDepth, p, 0).r);
			near = max(near, -wide);
			vec3 c = sane(textureLod(tColour, (vec2(p) + 1.0) * uPixel, 0.0).rgb);
			light += c;
			if (luma(c) > uBright) { bright += 1.0; soft += abs(wide); }
		}
	float blurred = smoothstep(1.2, 2.6, soft / max(bright, 1.0));
	oCell = vec4(near, bright / ${CELL * CELL}.0, blurred, 1.0);
	oLight = vec4(light / ${CELL * CELL}.0, 1.0);
}`;

/**
 * How far anything in front of the focus reaches into a cell from the cells around it, and whether
 * its bright light is a lamp's. A lamp may fill cells as well as a sky does, but only a sky goes on
 * for two more on every side; that is left to the ordinary blur.
 */
export const REACH = /* glsl */ `
uniform sampler2D tCells;
uniform int uCells;
void main() {
	ivec2 here = ivec2(gl_FragCoord.xy), last = textureSize(tCells, 0) - 1;
	float most = 0.0, sky = 1.0;
	int cells = max(uCells, 2);
	for (int y = -cells; y <= cells; y++)
		for (int x = -cells; x <= cells; x++) {
			vec4 cell = texelFetch(tCells, clamp(here + ivec2(x, y), ivec2(0), last), 0);
			int off = max(abs(x), abs(y));
			if (cell.r > float(max(off - 1, 0)) * ${CELL}.0) most = max(most, cell.r);
			if (off < 3) sky = min(sky, cell.g);
		}
	float lamps = texelFetch(tCells, here, 0).b * (1.0 - smoothstep(0.8, 1.0, sky));
	gl_FragColor = vec4(most, lamps, 0.0, 1.0);
}`;

/** The small picture without its lamps, and in alpha how far each pixel spreads. */
export const SMALL = /* glsl */ `
${BLUR}
uniform sampler2D tColour, tReach;
void main() {
	ivec2 p = ivec2(gl_FragCoord.xy) * 2, last = textureSize(tDepth, 0) - 1;
	vec4 wide;
	for (int i = 0; i < 4; i++)
		wide[i] = spread(texelFetch(tDepth, min(p + ivec2(i & 1, i >> 1), last), 0).r);
	// The nearest of the four decides, so an edge in focus never joins the blur behind it.
	float nearest = min(min(wide.x, wide.y), min(wide.z, wide.w));
	vec3 sum = vec3(0.0);
	float all = 0.0;
	for (int i = 0; i < 4; i++) {
		float w = step(abs(wide[i] - nearest), 1.0);
		sum += w * sane(texelFetch(tColour, min(p + ivec2(i & 1, i >> 1), last), 0).rgb);
		all += w;
	}
	vec3 c = sum / all;
	float lamps = texelFetch(tReach, ivec2(gl_FragCoord.xy) / ${CELL}, 0).g;
	gl_FragColor = vec4(c * (1.0 - lamps * over(c)), nearest);
}`;

/**
 * Gathers from a disc around each small pixel all light that spreads as far as here, into two
 * pictures: what lies behind the focus, and what lies in front of it, with how much it covers.
 */
export const GATHER = /* glsl */ `
layout(location = 0) out vec4 oFar;
layout(location = 1) out vec4 oNear;
${READ}
uniform sampler2D tSmall, tReach;
uniform vec2 uStep;
uniform int uLooks;
void main() {
	vec4 here = texelFetch(tSmall, ivec2(gl_FragCoord.xy), 0);
	float wide = max(abs(here.a), textureLod(tReach, vUv, 0.0).r);
	bool front = here.a < -0.5;
	if (wide < 0.6) {
		oFar = vec4(here.rgb, 1.0) * smoothstep(0.3, 1.0, here.a);
		oNear = vec4(0.0);
		return;
	}
	vec3 far = vec3(0.0), near = vec3(0.0);
	float farAll = 0.0, nearAll = 0.0;
	// Each of sixteen neighbours turns its looks and moves them in or out: together no two are alike.
	float own = turned(gl_FragCoord.xy), turn = own * 6.2831853, shift = fract(own * 5.0);
	// The area one look stands for, in areas of a disc of radius 1.
	float part = wide * wide / float(uLooks);
	for (int i = 0; i < uLooks; i++) {
		float r = sqrt((float(i) + shift) / float(uLooks)) * wide;
		float a = float(i) * 2.3999632 + turn;
		vec4 s = textureLod(tSmall, vUv + vec2(cos(a), sin(a)) * r * uStep, 0.0);
		// Light from behind passes only as far as this place is blurred itself: what is sharp here
		// stands in its way, and gives nothing to it either. That is why no edge gets a halo.
		float behind = front ? step(-0.5, s.a) : clamp(min(here.a, s.a) - r + 1.0, 0.0, 1.0);
		far += s.rgb * behind;
		farAll += behind;
		// Light from the front falls over everything, spread over its own disc.
		float before = clamp(-s.a - r + 1.0, 0.0, 1.0) * step(0.5, -s.a) * part / max(s.a * s.a, 1.0);
		near += s.rgb * before;
		nearAll += before;
	}
	float shown = min(farAll, 1.0) * (front ? 1.0 : smoothstep(0.3, 1.0, here.a));
	oFar = vec4(far / max(farAll, 1e-4) * shown, shown);
	oNear = vec4(near / max(nearAll, 1e-4), 1.0) * min(nearAll * 1.2, 1.0);
}`;

/** The looks were turned differently in each of four by four pixels; their mean has no pattern. */
export const SETTLE = /* glsl */ `
layout(location = 0) out vec4 oFar;
layout(location = 1) out vec4 oNear;
uniform sampler2D tFar, tNear;
uniform vec2 uStep;
void main() {
	vec4 far = vec4(0.0), near = vec4(0.0);
	for (int y = -1; y <= 1; y++)
		for (int x = -1; x <= 1; x++) {
			// Three soft looks across weigh five pixels as 1, 2, 2, 2, 1: two squares of four, halved.
			float w = (x == 0 ? 0.25 : 0.375) * (y == 0 ? 0.25 : 0.375);
			vec2 at = vUv + vec2(x, y) * 1.3333333 * uStep;
			far += w * textureLod(tFar, at, 0.0);
			near += w * textureLod(tNear, at, 0.0);
		}
	oFar = vec4(far.rgb / max(far.a, 1e-4), smoothstep(0.0, 0.12, far.a));
	oNear = near;
}`;

/** One point for each cell that holds a lamp: all its bright light, on one disc. */
export const LAMP_VERTEX = /* glsl */ `
${BLUR}
uniform sampler2D tColour, tReach;
uniform vec2 uPixel;
flat varying vec3 vLight;
flat varying vec2 vAway;
flat varying float vWide, vFront;
void main() {
	ivec2 cell = ivec2(position.xy);
	gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
	gl_PointSize = 1.0;
	vLight = vec3(0.0);
	vAway = vec2(0.0);
	vWide = vFront = 0.0;
	float lamps = texelFetch(tReach, cell, 0).g;
	if (lamps < 0.01) return;
	ivec2 last = textureSize(tDepth, 0) - 1;
	vec3 light = vec3(0.0);
	vec2 at = vec2(0.0);
	float all = 0.0, wide = 0.0;
	for (int y = 0; y < ${CELL}; y++)
		for (int x = 0; x < ${CELL}; x++) {
			ivec2 p = min(cell * ${CELL * 2} + ivec2(x, y) * 2, last);
			vec3 c = sane(textureLod(tColour, (vec2(p) + 1.0) * uPixel, 0.0).rgb);
			float share = over(c);
			if (share <= 0.0) continue;
			float w = luma(c) * share;
			light += c * share;
			// Weighed by its light, so a lamp that wanders from cell to cell keeps its one place.
			at += w * (vec2(p) + 1.0);
			wide += w * spread(texelFetch(tDepth, p, 0).r);
			all += w;
		}
	if (all <= 0.0) return;
	vWide = abs(wide / all);
	if (vWide < 1.0) return;
	vFront = wide < 0.0 ? 1.0 : 0.0;
	vLight = light * lamps / (3.1415927 * vWide * vWide);
	vAway = at / all * uPixel * 2.0 - 1.0;
	gl_Position = vec4(vAway, 0.0, 1.0);
	gl_PointSize = vWide * 2.0 + 3.0;
}`;

/** The disc: round, a little brighter at its rim, and a cat's eye towards the picture's corners. */
export const LAMP = /* glsl */ `
layout(location = 0) out vec4 oFar;
layout(location = 1) out vec4 oNear;
uniform sampler2D tSmall;
flat varying vec3 vLight;
flat varying vec2 vAway;
flat varying float vWide, vFront;
void main() {
	vec2 p = (gl_PointCoord - 0.5) * vec2(1.0, -1.0) * (vWide * 2.0 + 3.0) / vWide;
	float r = length(p), soft = 1.0 / vWide;
	float shape = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r);
	// The barrel of the lens cuts what comes from the side.
	shape *= 1.0 - smoothstep(1.0 - soft, 1.0 + soft, length(p + vAway * 0.42) / 1.1);
	shape *= 0.86 + 0.5 * pow(min(r, 1.0), 6.0);
	if (vFront < 0.5) {
		float here = texelFetch(tSmall, ivec2(gl_FragCoord.xy), 0).a;
		if (here < vWide * 0.92) shape *= clamp(here - r * vWide + 1.0, 0.0, 1.0);
	}
	vec4 light = vec4(vLight * shape, 0.0);
	oFar = light * (1.0 - vFront);
	oNear = light * vFront;
}`;

/** Lays the blur over the sharp picture, by how far each full pixel really is. */
export const LAY = /* glsl */ `
${BLUR}
uniform sampler2D tColour, tFar, tNear;
void main() {
	ivec2 p = ivec2(gl_FragCoord.xy);
	vec3 c = sane(texelFetch(tColour, p, 0).rgb);
	vec4 far = textureLod(tFar, vUv, 0.0), near = textureLod(tNear, vUv, 0.0);
	float wide = abs(spread(texelFetch(tDepth, p, 0).r));
	c = mix(c, far.rgb, smoothstep(0.3, 1.2, wide) * far.a);
	gl_FragColor = vec4(c * (1.0 - near.a) + near.rgb, 1.0);
}`;
