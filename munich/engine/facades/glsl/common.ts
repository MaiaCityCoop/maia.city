// What every part of the faces' shader shares. Lengths are metres, along the wall and up from the
// ground floor. The parts leave their findings in the f… variables; light.ts reads them.
export const COMMON = /* glsl */ `
flat varying vec4 vSize;
flat varying vec4 vRows;
flat varying vec4 vPane;
flat varying vec4 vKind;
varying vec2 vAt;
uniform sampler2D uGrain, uSigns;
uniform float uHour, uBloom;

/** Share of glass, of direct and of sky light here; how far the surface leans; light it gives off. */
float fGlass = 0.0, fSun = 1.0, fSky = 1.0, fRough = 0.9;
/** 1 where a wall stands free over its neighbours and has all the sky there is. */
float fFree = 0.0;
vec2 fLean = vec2(0.0);
/** How far a pane hangs out of plumb, along the wall and up: it mirrors another piece of street. */
vec2 gTip = vec2(0.0);
/** How much a pane is wavy: old glass more than new. */
float gWave = 0.014;
vec3 fGlow = vec3(0.0), fTone = vec3(0.5);
/** A frame of the wall: from the eye, the way inwards per metre of depth, and the sun. */
vec3 fEye, fSunAt;
vec2 fRay;
/** Metres one pixel covers along the wall and up. */
vec2 fPx;

uvec3 dice3(uvec3 v) {
	v = v * 1664525u + 1013904223u;
	v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
	v ^= v >> 16u;
	v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
	return v;
}
/** Three chances in 0..1 for a numbered thing of a house. */
vec3 dice(float a, float b, float c) {
	uvec3 q = uvec3(ivec3(floor(vec3(a, b, c)) + 512.0));
	return vec3(dice3(q) >> 8u) / 16777216.0;
}
/** 1 inside a rectangle around 0, soft over one pixel. */
float box(vec2 p, vec2 h) {
	vec2 d = clamp((h - abs(p)) / fPx + 0.5, 0.0, 1.0);
	return d.x * d.y;
}
float band(float x, float from, float to, float px) {
	return clamp((x - from) / px + 0.5, 0.0, 1.0) * clamp((to - x) / px + 0.5, 0.0, 1.0);
}
/** How much of a pixel of width px falls on bars of half width h that repeat, one at 0. */
float bars(float x, float every, float h, float px) {
	vec2 at = (vec2(x) + vec2(0.5, -0.5) * px) / every + 0.5;
	vec2 n = floor(at);
	vec2 sum = n * 2.0 * h + clamp((at - n - 0.5) * every, -h, h);
	return clamp((sum.x - sum.y) / px, 0.0, 1.0);
}
/** The sun's shadow under a ledge that sticks out: 1 in the light. */
float under(float below, float out_, float px) {
	float drop = out_ * max(fSunAt.y, 0.0) / max(fSunAt.z, 0.06);
	return 1.0 - clamp(below / px + 0.5, 0.0, 1.0) * clamp((drop - below) / (px + 0.02) + 0.5, 0.0, 1.0);
}
`;
