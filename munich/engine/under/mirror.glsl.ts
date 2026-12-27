// What a window mirrors for whoever rides behind it: the lit carriage, brighter than any tunnel.
// The benches and the people in the glass are those of the carriage the eye is in, told by
// folk/riders.ts; an empty carriage looks empty in its panes, too.
import { FIGURE } from '../move/room/oneself.glsl';

/** Benches and people of one carriage the glass has room for. */
export const BENCHES = 16;
export const MIRRORED = 14;

export const CABIN = /* glsl */ `
/** Metres ahead of the carriage's middle where the back of a bench stands; 99 for none. */
uniform float uBench[${BENCHES}];
/** The eyes of whoever is aboard: left, over the rails, ahead; and a number that dresses them. */
uniform vec4 uFolk[${MIRRORED}];
/** Heights over the rails between which there is glass. */
uniform vec2 uGlassed;
${FIGURE}
/** From a place on a pane, in the carriage: x to its left, y over the rails, z ahead. */
vec3 cabinSeen(vec3 at, vec3 way, vec3 me) {
	vec3 w = mix(vec3(1e-4), way, step(1e-4, abs(way)));
	vec3 white = vec3(1.0, 0.965, 0.9) * uLux * 100.0;
	float side = sign(at.x);
	float tx = (-side * 1.34 - at.x) / w.x, ty = ((w.y > 0.0 ? 3.1 : 1.04) - at.y) / w.y;
	if (tx < 0.0) tx = 1e3;
	vec3 hit = at + w * min(min(tx, ty), 40.0);
	// The windows on the other side, dark between white posts, mirror the carriage once more.
	float post = abs(fract(hit.z / 2.24) - 0.5);
	float glass = smoothstep(1.76, 1.8, hit.y) * smoothstep(2.74, 2.7, hit.y) * smoothstep(0.47, 0.455, post);
	vec3 seen = white * mix(0.85, 0.15 + 0.12 * smoothstep(1.7, 2.7, hit.y), glass);
	if (ty < tx) {
		float strip = smoothstep(0.11, 0.06, abs(abs(hit.x) - 0.69));
		seen = w.y < 0.0 ? white * 0.14 : mix(white, vec3(1.0, 0.97, 0.9) * uLux * 1900.0, strip);
	}
	float far = min(tx, ty);
	// The benches stand across the car, two by two with a gap for the knees between them.
	for (int i = 0; i < ${BENCHES}; i++) {
		vec2 z = (vec2(-0.07, 0.07) + uBench[i] - at.z) / w.z;
		float t = max(min(z.x, z.y), 0.0), last = max(z.x, z.y);
		for (int k = 0; k < 2; k++) {
			float s = k == 0 ? 1.0 : -1.0;
			vec2 x = (s * vec2(0.36, 1.28) - at.x) / w.x;
			float in_ = max(t, min(x.x, x.y)), out_ = min(last, max(x.x, x.y));
			float high = at.y + w.y * in_;
			if (in_ >= out_ || in_ >= far || high < 1.42 || high > 2.13) continue;
			far = in_;
			seen = uLux * vec3(17.0, 24.0, 46.0) * (0.4 + 0.6 * smoothstep(1.4, 2.1, high));
		}
	}
	// Whoever is aboard, each at their own place.
	float flat_ = dot(w.xz, w.xz);
	for (int i = 0; i < ${MIRRORED}; i++) {
		vec4 who = uFolk[i];
		vec2 to = who.xz - at.xz;
		float t = dot(to, w.xz) / flat_;
		float off = (to.x * w.z - to.y * w.x) / sqrt(flat_);
		if (who.y <= 0.0 || t < 0.1 || t > far + 0.3 || abs(off) > 0.3) continue;
		vec3 skin = mix(vec3(0.34, 0.23, 0.17), vec3(0.12, 0.075, 0.05), step(0.72, fract(who.w * 53.0)));
		vec3 hair = mix(vec3(0.045, 0.032, 0.025), vec3(0.2, 0.14, 0.08), step(0.6, fract(who.w * 31.0)));
		vec3 coat = mix(vec3(0.05, 0.055, 0.075), vec3(0.24, 0.22, 0.2), step(0.6, fract(who.w * 71.0)));
		vec4 one = figure(vec2(off, at.y + w.y * t - who.y), 0.2, skin, hair, coat);
		seen = mix(seen, white * 1.15 * one.rgb, one.a);
	}
	// Whoever looks sees himself before all of it.
	float near = dot(me, way);
	if (near > 0.15 && abs(at.x + me.x) < 1.4) {
		vec3 past = way * near - me;
		vec2 on = vec2(length(past.xz) * sign(past.z + 1e-4), past.y);
		vec4 own = figure(on, 0.2, vec3(0.36, 0.24, 0.175), vec3(0.045, 0.034, 0.026), vec3(0.06, 0.065, 0.08));
		seen = mix(seen, white * 1.1 * own.rgb, own.a);
	}
	// The rubber around a pane is thick: near it the glass lies in its shadow.
	return seen * smoothstep(uGlassed.x - 0.02, uGlassed.x + 0.12, at.y) * smoothstep(uGlassed.y + 0.02, uGlassed.y - 0.07, at.y);
}
`;
