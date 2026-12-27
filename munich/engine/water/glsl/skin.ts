// The skin of the water: every wave smaller than a boat, as slopes. Ripples ride on the current,
// others stand still over the stones, wind roughens the lakes in patches, and white water bubbles
// where it falls. The material and its mirror both read it here, so they agree on every pixel.
import { PEBBLES, SLOPE_STEPS } from '../pictures';
import { WAKES_GLSL } from '../wakes';
import { WAVE_GLSL } from '../wave';

/** Bytes of the ripple picture that make its mean slope. */
const MEAN = 45;
export const PEBBLE_SPAN = PEBBLES;
export { SLOPE_STEPS };

export const SKIN_GLSL = /* glsl */ `
uniform sampler2D tRipple;
${WAVE_GLSL}
${WAKES_GLSL}
/** Light of a sound size. A pixel without a number would come out of min() as the brightest light. */
vec3 sound(vec3 light, float most) {
	float sum = light.r + light.g + light.b;
	return isnan(sum) || isinf(sum) ? vec3(0.0) : clamp(light, vec3(0.0), vec3(most));
}
struct Skin {
	/** Rise per metre east and south. */
	vec2 slope;
	/** Slopes too fine for this pixel; they turn into roughness. */
	float lost;
	/** White water, 0 to 1. */
	float foam;
	/** How thick the foam lies, 0 to 1. */
	float bubbles;
	/** Air in the water, which makes it milky before it makes it white. */
	float milk;
};
/** Most of Munich's water runs north-north-east; ripples line up with that. */
const mat2 RUNS = mat2(0.42, -0.91, 0.91, 0.42);

float chance(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x),
		mix(chance(i + vec2(0, 1)), chance(i + vec2(1, 1)), f.x), f.y);
}
/** span: metres the picture covers along the run of the water, and across it. */
vec4 ripple(vec2 at, vec2 span, vec2 gx, vec2 gy) {
	vec4 v = textureGrad(tRipple, at * RUNS / span, gx * RUNS / span, gy * RUNS / span);
	return (v * 255.0 - 128.0) / ${MEAN.toFixed(1)};
}
/** Leans a wave's top so that it never mirrors what is below the horizon: there lies more water,
 * and that mirrors the sky in its turn. Without it every crest wears a black line. */
vec3 upright(vec3 up, vec3 toEye) {
	vec3 ray = reflect(-toEye, up);
	if (ray.y >= 0.03) return up;
	return normalize(normalize(vec3(ray.x, 0.03, ray.z)) + toEye);
}
/** Ripples carried by the current: two looks that take turns, so the picture never stretches. */
vec4 carried(vec2 at, vec2 flow, vec2 span, float beat, vec2 gx, vec2 gy) {
	float turn = uTime / beat + cloudy(at * 0.21) * 0.9;
	float a = fract(turn), b = fract(turn + 0.5);
	float w = abs(a * 2.0 - 1.0);
	vec4 one = ripple(at - flow * (a - 0.5) * beat + floor(turn) * 3.7, span, gx, gy);
	vec4 two = ripple(at - flow * (b - 0.5) * beat + floor(turn + 0.5) * 3.7 + 19.0, span, gx, gy);
	vec4 v = one * (1.0 - w) + two * w;
	v /= sqrt(w * w + (1.0 - w) * (1.0 - w));
	return vec4(v.xy * transpose(RUNS), v.zw);
}
vec4 ripple(vec2 at, float span, vec2 gx, vec2 gy) { return ripple(at, vec2(span), gx, gy); }
vec4 carried(vec2 at, vec2 flow, float span, float beat, vec2 gx, vec2 gy) {
	return carried(at, flow, vec2(span), beat, gx, gy);
}
/** Rings that drops leave. */
vec2 pattering(vec2 at) {
	vec2 lean = vec2(0.0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (2.4 + float(i) * 1.9) + float(i) * 17.3;
		vec2 cell = floor(p);
		float when = uTime * 1.3 + chance(cell) * 7.0;
		float age = fract(when);
		vec2 to = fract(p) - 0.5 - 0.3 * (vec2(chance(cell + floor(when)), chance(cell - floor(when))) - 0.5);
		float away = length(to);
		float off = away - age * 0.45;
		lean += to / max(away, 1e-3) * sin(off * 60.0) * smoothstep(0.09, 0.0, abs(off)) * (1.0 - age);
	}
	return lean;
}
/** How much of a wave of this length is finer than the pixel. */
float gone(float span, float pixel) { return smoothstep(span * 0.02, span * 0.2, pixel); }
/** White water that covers about the share many: x how much of the pixel, y how thick it lies. */
vec2 frothOf(vec4 coarse, vec4 fine, float many, float pixel) {
	float lace = 0.5 + 0.244 * (0.62 * coarse.w + 0.38 * fine.w);
	float soft = 0.07 + 0.45 * gone(0.9, pixel);
	float cover = smoothstep(1.0 - many - soft, 1.0 - many + soft, lace) * smoothstep(0.0, 0.15, many);
	return vec2(cover, clamp((lace - 1.0 + many) * 1.3 + many * 0.25 + 0.09 * fine.z, 0.0, 1.0));
}

/** white: foam the standing wave brings; deep: metres of water here; edge: metres from the bank. */
Skin skinAt(vec2 at, vec2 gx, vec2 gy, vec2 flow, float rough, float white, float still, float deep, float edge) {
	Skin s;
	float pixel = max(length(gx), length(gy));
	float speed = length(flow);
	float free = clamp(deep / 0.5, 0.0, 1.0);
	float wind = length(uBreeze);
	s.slope = heave(at, still, rough).xy * free * (1.0 - gone(2.2, pixel));
	s.lost = 0.0;
	s.foam = 0.0;
	s.bubbles = 0.5;
	s.milk = 0.0;
	if (still < 1.0) {
		float run = (1.0 - still) * min(0.35 + free, 1.0);
		// The bed below decides where the skin is smooth and where it boils: patches that stay.
		float boils = smoothstep(0.3, 0.7, cloudy(at * RUNS * vec2(0.075, 0.17) + 3.0) * 0.6 + cloudy(at * 0.42) * 0.4);
		float fine = run * mix(0.6, 1.5, boils) * (0.014 + 0.021 * min(speed, 3.0) + 0.17 * rough + 0.004 * min(wind, 10.0));
		vec4 a = carried(at, flow, 7.3, 1.9, gx, gy);
		vec4 b = carried(at + 31.0, flow * 0.85, 2.9, 1.3, gx, gy);
		// Over stones the water stands in the same folds all day, only trembling a little.
		// The stones lie as they fell, so the picture is pushed about until it never repeats.
		vec2 strewn = vec2(cloudy(at * 0.19 + 41.0), cloudy(at * 0.19 + 67.0)) * 5.0 + 0.9 * vec2(cloudy(at * 0.83), cloudy(at * 0.83 + 23.0));
		vec4 c = ripple(at + strewn + 0.05 * a.xy, vec2(3.3, 5.9), gx, gy);
		c.xy = c.xy * transpose(RUNS);
		s.slope += fine * (0.75 * a.xy + 0.65 * b.xy) + run * 0.24 * rough * c.xy;
		s.lost += fine * fine * (gone(7.3, pixel) + gone(2.9, pixel)) * 0.8
			+ run * rough * rough * 0.045 * gone(4.0, pixel);
		// Fast water is never glass: a grain of short ripples runs on it, and glints.
		float grain = smoothstep(0.6, 2.2, speed) * (1.0 - gone(0.95, pixel));
		if (grain > 0.01) s.slope += run * grain * 0.075 * carried(at + 47.0, flow * 0.9, 0.95, 0.7, gx, gy).xy;
		s.lost += run * smoothstep(0.6, 2.2, speed) * 0.004 * gone(0.95, pixel);
		// Water that hurries over stones is broken finer than any picture: it mirrors little sky and
		// shows its own green instead.
		s.lost += run * mix(0.5, 1.3, boils) * (0.011 * smoothstep(0.3, 1.2, speed) + 0.13 * rough * smoothstep(0.08, 0.36, rough));
		// Single crests break over the stones of a riffle; a weir and the wave are white all over.
		// Of a riffle seen from afar a share of white is left, no longer its single crests.
		float broken = smoothstep(0.1, 0.36, rough) * mix(0.25, 1.0, boils);
		// They stand in flocks where the bed is high, and between the flocks there is hardly one.
		float flock = smoothstep(0.36, 0.68, cloudy(at * RUNS * vec2(0.11, 0.26) + 71.0) * 0.7 + cloudy(at * 0.57 + 13.0) * 0.3);
		float low = mix(1.7, 0.3, flock);
		float crests = broken * mix(smoothstep(low, low + 0.95, 0.42 * a.z + 0.85 * c.z), 0.3 * flock, gone(4.0, pixel));
		float many = max(max(smoothstep(0.55, 1.0, rough) * 0.82, crests * 0.94), white);
		if (many > 0.01) {
			// Fast water pulls the foam out long; coarse lumps push the fine lace about, so that
			// no two holes in it are alike.
			vec4 d = carried(at + 5.0, flow * 0.8, vec2(5.3, 2.1), 1.1, gx, gy);
			vec4 e = carried(at + 17.0 + 0.09 * d.xy, flow * 0.65, vec2(1.37, 0.73), 0.6, gx, gy);
			vec2 froth = frothOf(d, e, many, pixel);
			s.foam = froth.x;
			s.bubbles = froth.y;
			s.milk = many * smoothstep(0.0, 0.3, many);
			// Foam lies in lumps, and the sun shades every one of them.
			s.slope += s.foam * (0.2 * d.xy + 0.3 * e.xy) * (1.0 - gone(0.7, pixel)) + s.milk * 0.1 * d.xy;
		}
	}
	if (still > 0.0) {
		// Gusts wander over a lake as dark patches; under the trees of the lee shore it stays flat.
		vec2 way = uBreeze / max(wind, 1e-3);
		vec2 cross_ = vec2(-way.y, way.x);
		vec2 on = vec2(dot(at, way) - uTime * wind * 0.45, dot(at, cross_));
		float gust = cloudy(on * vec2(0.013, 0.03)) * 0.65 + cloudy(on * vec2(0.05, 0.11) + 7.0) * 0.35;
		gust = mix(smoothstep(0.32, 0.68, gust), 1.0, clamp(wind / 14.0, 0.0, 1.0));
		float fine = still * free * smoothstep(0.0, 9.0, edge) * (0.006 + min(0.0145 * wind, 0.16) * gust);
		vec2 drift = way * (0.35 + 0.03 * wind);
		vec4 a = carried(at, drift, 4.3, 3.1, gx, gy);
		vec4 b = carried(at * 1.03 + 11.0, drift * 0.6 + cross_ * 0.12, 1.7, 2.3, gx, gy);
		s.slope += fine * (0.8 * a.xy + 0.6 * b.xy);
		s.lost += fine * fine * (gone(4.3, pixel) + gone(1.7, pixel)) * 0.6;
	}
	s.slope += ringsOn(at).xy * free;
	if (uRain > 0.02) s.slope += pattering(at) * uRain * 0.09 * smoothstep(0.07, 0.01, pixel);
	s.lost += uRain * 0.003;
	return s;
}
/** The wave to surf shapes its own water: glassy up to the crest, foam behind. */
Skin withWave(Skin s, vec2 at, vec3 wave) {
	if (wave.x == 0.0 && wave.y == 0.0) return s;
	const float o = 0.06;
	vec2 lean = vec2(eisbachWave(at + vec2(o, 0.0)).x, eisbachWave(at + vec2(0.0, o)).x) - wave.x;
	s.slope = s.slope * mix(1.0, 0.45, wave.z) + lean / o;
	s.foam *= 1.0 - wave.z;
	s.milk *= 1.0 - wave.z;
	return s;
}
`;
