// Marching a ray through the clouds. Long strides look for a cloud; inside one the steps are short,
// and from every step the light's way back to the sun is measured too.
import { AIR_GLSL } from './air.glsl';
import { FIELD_GLSL, SPAN } from './cloudfield';
import { LOSS_GLSL } from './cloudlight';
import { VEIL_GLSL } from './veil';

/**
 * How a cloud gives its light away, measured on photographs of Munich's skies. Of the sun: a part
 * that a few metres of cloud already swallow, which draws every billow, and one that goes deep. Of
 * the sky: what always arrives, what a clear way up adds, and how fast that goes. Of the ground,
 * which a high sun lights far more than the sky does.
 */
const GLOW = { much: 0.68, near: 0.6, deep: 0.15, sky: 0.1, open: 0.6, lost: 0.13, ground: 1.3 };

/** The plain twin of the light below for one colour, seen away from the sun. `up` is loss above. */
export function brightOf(
	light: { sun: number; sky: number; ground: number; held: number },
	at: { shade: number; up: number; h: number }
): number {
	const deep =
		GLOW.much * Math.exp(-GLOW.near * at.shade) + (1 - GLOW.much) / (1 + GLOW.deep * at.shade);
	const fill = GLOW.sky + GLOW.open / (1 + GLOW.lost * at.up);
	const below = GLOW.ground * (1 - at.h) ** 2 * 0.4;
	return light.sun * light.held * 0.0795775 * 2.9 * deep + light.sky * fill + light.ground * below;
}

export const MARCH_GLSL = /* glsl */ `
${AIR_GLSL}
${FIELD_GLSL}
uniform vec3 uLow, uHigh, uFill, uBounce;
uniform vec4 uFlash;
/** The share of the sun's light on a cloud that a picture shows, exposed for the street below. */
uniform float uHeld;
uniform float uRain, uNightly;

float lobe(float c, float g) {
	return 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
}
${LOSS_GLSL}
${VEIL_GLSL}
/** Light one step of cloud sends to the eye. */
vec3 glowAt(vec3 p, float d, float lod, float ahead, bool fine) {
	float h = clamp((p.y - uSlab.x) / (uSlab.y - uSlab.x), 0.0, 1.0);
	// The next metres towards the light in full detail, for every billow shades the one behind it;
	// all the rest from the block that holds it.
	vec2 far = lossAt(p + uLightDir * 80.0);
	float shade = far.x + uStuff.y * (cloudAt(p + uLightDir * 16.0, lod, fine, 1.0) * 45.0
		+ cloudAt(p + uLightDir * 55.0, lod + 1.0, false, 1.0) * 50.0);
	// Forward for the silver rim, a little back for the lit side; then what bounced around inside,
	// which gets far deeper than straight light and is weak where the cloud is thin.
	// A sun at the horizon has shone through many clouds before this one: little of it goes deep.
	float low = mix(0.35, 1.0, smoothstep(0.0, 0.25, uLightDir.y));
	float straight = (lobe(ahead, 0.85) * 0.4 + lobe(ahead, 0.5) * 0.5 + lobe(ahead, -0.15) * 0.3) * exp(-shade);
	float round_ = 0.0795775 * 2.9 * (${GLOW.much} * exp(-${GLOW.near} * shade)
		+ ${1 - GLOW.much} * low / (1.0 + ${GLOW.deep} * shade));
	round_ *= 1.0 - 0.45 * exp(-shade - d * 6.0) * (0.5 - 0.5 * ahead);
	// Light that was turned aside a few times still goes mostly on: near the sun even thick cloud glows.
	round_ *= 1.0 + 3.0 * pow(max(ahead, 0.0), 8.0);
	vec3 light = mix(uLow, uHigh, h) * (straight + round_) * uHeld;
	// Under a closed cover the thin places are far brighter than the folds.
	float open_ = 1.0 / (1.0 + mix(${GLOW.lost}, 0.3, uLid) * far.y);
	// What arrives in a cloud has been through so much of it that little of its blue is left.
	vec3 fill = mix(uFill, vec3(dot(uFill, vec3(0.2126, 0.7152, 0.0722))), mix(0.6, 0.55, uLid));
	float ground = mix(0.7, ${GLOW.ground}, smoothstep(0.05, 0.4, uSunDir.y) * (1.0 - uLid));
	// The street lamps' orange, which a closed cover sends back to the city.
	vec3 below = uBounce * mix(vec3(1.0), vec3(1.3, 0.97, 0.65), uNightly * (0.4 + 0.6 * uLid));
	light += fill * (${GLOW.sky} + ${GLOW.open} * open_) + below * ground * (1.0 - h) * (1.0 - h) * (1.0 - 0.6 * d);
	vec3 off = p - uFlash.xyz;
	return light + uFlash.w * vec3(0.72, 0.84, 1.0) / (0.12 + dot(off, off) / 1.1e6);
}
/**
 * Clouds along a ray up to a distance: their light, and in w what they let through. way is where
 * they are, so that the air in front of them and the last picture can be put in the right place.
 */
vec4 heapsAlong(vec3 eye, vec3 dir, float most, float start, int steps, out float way) {
	way = 0.0;
	float y = abs(dir.y) < 1e-4 ? 1e-4 : dir.y;
	float a = (uSlab.x - eye.y) / y, b = (uSlab.y - eye.y) / y;
	// From above one sees the whole field, down to where the air swallows it.
	float reach = eye.y > uSlab.x ? 22000.0 : 9000.0 * (1.0 + uCell);
	float near = max(min(a, b), 0.0), far = min(max(a, b), min(most, near + reach));
	if (far <= near || near > 34000.0) return vec4(0.0, 0.0, 0.0, 1.0);
	float ahead = dot(dir, uLightDir);
	float stride = (far - near) / 30.0;
	float t = near + stride * start, seen = 1.0, weight = 0.0, last = near;
	vec3 light = vec3(0.0), glow = vec3(0.0);
	// What has been added since the light was last asked for: it changes slowly along a ray.
	float due = 1.0;
	// Fewer steps are longer ones: the next pictures fill in what a moving one leaves out.
	float rough = 128.0 / float(steps + 32);
	int calm = 0;
	bool inside = false;
	// Up to here every step is a short one: the skin of a cloud has to be met, not jumped over.
	float until = 0.0;
	for (int i = 0; i < 160; i++) {
		if (i >= steps || t >= far || seen < 0.04) break;
		vec3 p = eye + dir * t;
		float lod = log2(max(t, 1.0) * uStuff.w / 47.0);
		// Behind more than a third of the cloud nobody sees its small billows.
		bool fine = inside && seen > 0.65;
		float d = cloudAt(p, lod, fine, laneAt(p));
		// The deeper in the cloud, the less a step shows, and the longer it may be. Whoever has used
		// up most steps hurries, or the sky behind would shine through a thick cloud in white dots.
		float hurry = i * 3 > steps * 2 ? 3.0 : 1.0;
		float part = min(stride, (29.0 + t * 0.0072) * rough
			* (2.0 - seen) * (1.0 + 0.6 * uSlab.w) * hurry);
		if (!inside) {
			if (d <= 0.0) { last = t; t += stride; continue; }
			inside = true;
			calm = 0;
			until = t;
			t = max(last, t - stride) + part * start;
			continue;
		}
		if (t < until) part *= rough > 1.0 ? 0.45 : 0.25;
		else if (d * uStuff.y * part > 0.4 + uSlab.w && seen > 0.9) {
			until = t;
			t -= part * (0.8 - 0.2 * start);
			continue;
		}
		if (d > 0.0) {
			calm = 0;
			part = min(part, max(0.88 * rough / (d * uStuff.y), 5.0) * hurry);
			float kept = exp(-d * uStuff.y * part);
			float gain = seen * (1.0 - kept);
			due += gain;
			if (due > 0.16) {
				glow = glowAt(p, d, lod, ahead, fine);
				due = 0.0;
			}
			light += gain * glow;
			way += gain * t;
			weight += gain;
			seen *= kept;
		} else if (++calm > 4) {
			inside = false;
			last = t;
		}
		t += part;
	}
	if (weight <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
	way /= weight;
	seen = seen < 0.05 ? 0.0 : seen;
	// Clear air between the eye and the cloud, for the part of the picture the cloud fills. Mist
	// comes later, over the whole sky at once (haze.ts), and may not be laid twice.
	vec3 haze = mix(behindClouds(normalize(vec3(dir.x, max(dir.y, 0.006), dir.z))), uGrey, uLid);
	vec3 body = mix(haze, light / weight, exp(-lossOf(eye, dir, way * 0.55).rgb));
	seen = mix(seen, 1.0, smoothstep(24000.0, 34000.0, near));
	return vec4(body * (1.0 - seen), seen);
}
/** Shafts of rain between the eye and the clouds they fall from, where these are deepest: loss. */
float rainAlong(vec3 eye, vec3 dir, float most) {
	if (uRain <= 0.0 || eye.y > uSlab.x) return 0.0;
	float reach = min(min(most, (uSlab.x - eye.y) / max(dir.y, 0.03)), 12000.0), last = 400.0, sum = 0.0;
	for (float i = 1.0; i < 7.0; i++) {
		float t = max(reach * i * i / 36.0, last);
		vec3 p = eye + dir * 0.5 * (last + t);
		// Drops fall slower than the wind blows, so every shaft leans back from its cloud.
		vec2 at = p.xz - uDrift + vec2(0.52, 0.31) * (uSlab.x - p.y);
		sum += smoothstep(0.5, 1.0, textureLod(uCloudMap, at / ${SPAN.toFixed(1)}, 0.0).b) * (t - last);
		last = t;
	}
	return sum * uRain * 4e-4;
}
/** The same with the veils far behind them and the rain in front. */
vec4 cloudsAlong(vec3 eye, vec3 dir, float most, float start, int steps, out float way) {
	vec4 all = heapsAlong(eye, dir, most, start, steps, way);
	if (all.a > 0.0 && most >= 60000.0) {
		vec4 veil = veilAlong(dir);
		all = vec4(all.rgb + all.a * veil.rgb, all.a * veil.a);
	}
	float kept = exp(-rainAlong(eye, dir, most));
	return vec4(mix(uGrey * 0.5, all.rgb, kept), all.a * kept);
}
`;
