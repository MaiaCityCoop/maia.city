// The shaders of everything that happens on the way through the glass (see front.ts): drops, mist and
// scratches, and light that comes back out of the film.
import { SANE } from './focus.glsl';

/** A quarter of the size, each pixel the mean of its sixteen. */
export const QUARTER = /* glsl */ `
${SANE}
uniform sampler2D tFrom;
uniform vec2 uPixel;
void main() {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < 4; i++)
		sum += sane(textureLod(tFrom, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uPixel, 0.0).rgb);
	gl_FragColor = vec4(sum * 0.25, 1.0);
}`;

/** Only what is so bright that it goes through the film, softened along one side and the other. */
export const BACK = /* glsl */ `
uniform sampler2D tFrom;
uniform vec2 uWay;
uniform float uExposure;
void main() {
	float sum = 0.0, all = 0.0;
	for (int i = -4; i <= 4; i++) {
		float w = exp(-float(i * i) / 5.0);
		vec3 c = textureLod(tFrom, vUv + uWay * float(i), 0.0).rgb;
		// Without an exposure this is the second way and the light is known already.
		float y = uExposure > 0.0
			? clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExposure - 1.6, 0.0, 14.0) : c.r;
		sum += y * w;
		all += w;
	}
	gl_FragColor = vec4(sum / all);
}`;

/**
 * Drops as small balls of water: each shows the whole street behind it, small and upside down.
 * `uBlur` is how far a point on the glass spreads, in heights of the picture: what is smaller than
 * that is all softness and has next to no strength left.
 */
export const DROP_VERTEX = /* glsl */ `
attribute vec4 spot;
uniform float uAspect, uBlur, uScale;
varying vec2 vAt, vHome;
varying float vSoft;
void main() {
	vAt = position.xy * 1.1;
	float size = spot.z * uScale;
	vSoft = uBlur / max(size + uBlur, 1e-6);
	vHome = vec2(spot.x / uAspect, 1.0 - spot.y);
	vec2 half2 = size * vec2(1.0, spot.w) + uBlur;
	vec2 at = vHome * 2.0 - 1.0 + vAt * half2 * 2.0 * vec2(1.0 / uAspect, 1.0);
	gl_Position = spot.z < 0.0003 ? vec4(2.0) : vec4(at, 0.0, 1.0);
}`;
export const DROP = /* glsl */ `
varying vec2 vAt, vHome;
varying float vSoft;
uniform float uAspect;
void main() {
	vec2 p = vAt;
	// Fuller below than above, as anything that hangs.
	p.x *= 1.0 + 0.3 * smoothstep(-0.1, 1.0, p.y);
	float r = length(p);
	float shape = 1.0 - smoothstep(0.93 * (1.0 - vSoft), 1.0, r);
	if (shape <= 0.0) discard;
	// Which place of the street stands in this place of the drop: all of it, turned over, whichever
	// drop it is; only a little depends on where the drop itself sits. Out of focus it runs together.
	vec2 look = mix(vHome, vec2(0.5), 0.6)
		- p * vec2(1.0 / uAspect, 1.0) * (0.22 + 0.3 * r * r) * (1.0 - 0.6 * vSoft);
	float light = mix(1.2, mix(0.4, 1.2, vSoft), smoothstep(0.6, 1.0, r));
	shape *= 1.0 - 0.9 * vSoft;
	gl_FragColor = vec4(look * shape, light * shape, shape);
}`;

/** Whether the sun is really seen from here is asked once, around its place in the picture. */
export const VERTEX = /* glsl */ `
uniform highp sampler2D tDepth;
uniform vec4 uSunAt;
varying vec2 vUv;
varying float vSun;
void main() {
	vUv = uv;
	gl_Position = vec4(position.xy, 0.0, 1.0);
	float open = 0.0;
	if (uSunAt.z > 0.0)
		for (int i = 0; i < 16; i++) {
			float a = float(i) * 2.3999632, r = sqrt(float(i) + 0.5) * 0.0035;
			vec2 at = clamp(uSunAt.xy + vec2(cos(a) / uSunAt.w, sin(a)) * r, 0.002, 0.998);
			open += step(1.0, textureLod(tDepth, at, 0.0).r) / 16.0;
		}
	vSun = open * uSunAt.z;
}`;

export const THROUGH = /* glsl */ `
${SANE}
varying float vSun;
uniform sampler2D tColour, tInside, tVeil, tDrops, tBack;
uniform vec2 uVeilStep;
uniform vec3 uSunLight;
uniform float uDrops, uMist, uBack, uExposure;
uniform vec2 uScratch;
uniform vec4 uSunAt;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
		mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 veil() {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < 4; i++)
		sum += textureLod(tVeil, vUv + (vec2(i & 1, i >> 1) - 0.5) * 1.4 * uVeilStep, 0.0).rgb;
	return sum * 0.25;
}
/** Breath on cold glass: thick at the rim, in fingers, and clear where one looks. */
vec3 misted(vec3 c) {
	vec2 p = (vUv - 0.5) * vec2(1.85, 1.75);
	float rim = length(p) + (noise(vUv * 5.0) - 0.5) * 0.3 + (noise(vUv * 17.0) - 0.5) * 0.1;
	float thick = uMist * 0.88 * smoothstep(1.2 - 0.6 * uMist, 1.5 - 0.35 * uMist, rim + 0.18);
	vec3 soft = veil();
	return mix(c, soft * 0.92 + 0.012 / uExposure, thick);
}
/** Sun in hairlines that all but run one way, and a little of it over the whole glass. */
vec3 scratched() {
	vec2 d = (vUv - uSunAt.xy) * vec2(uSunAt.w, 1.0);
	float sum = 0.0;
	for (int i = 0; i < 7; i++) {
		float own = hash(vec2(float(i), 3.0));
		float a = uScratch.x + (own - 0.5) * (i == 0 ? 0.0 : 0.62);
		vec2 way = vec2(cos(a), sin(a));
		float along = dot(d, way), off = abs(dot(d, vec2(-way.y, way.x)));
		// A scratch is no ruler's line: it comes and goes.
		float broken = 0.45 + 0.55 * noise(vec2(along * (14.0 + 9.0 * own), float(i) * 7.0));
		float fine = i == 0 ? 160.0 : 420.0;
		sum += exp(-off * fine) * exp(-abs(along) * (i == 0 ? 1.7 : 3.4)) * broken * (i == 0 ? 0.8 : 0.4);
	}
	float r = length(d);
	return uSunLight * (sum + 0.16 * exp(-r * 4.5) + 0.035 * exp(-r * 1.4));
}
void main() {
	vec3 c = sane(textureLod(tColour, vUv, 0.0).rgb);
	if (uDrops > 0.0) {
		vec4 drop = textureLod(tDrops, vUv, 0.0);
		if (drop.a > 0.004) {
			vec3 through = textureLod(tInside, clamp(drop.xy / drop.a, 0.0, 1.0), 0.0).rgb;
			c = mix(c, through * drop.z / drop.a, min(drop.a, 1.0));
		}
	}
	if (uMist > 0.0) c = misted(c);
	if (vSun > 0.0) c += scratched() * vSun * uScratch.y / uExposure;
	// The film's lowest layer is the red one: light that comes back out of its base lands there.
	if (uBack > 0.0) {
		// Seen only where the light itself is not: round a lamp, never over a whole bright sky.
		float own = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExposure - 1.6, 0.0, 14.0);
		float back = max(textureLod(tBack, vUv, 0.0).r - own, 0.0);
		c += vec3(1.0, 0.24, 0.05) * back * uBack / uExposure;
	}
	gl_FragColor = vec4(c, 1.0);
}`;
