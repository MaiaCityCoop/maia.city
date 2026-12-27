// Marching a ray through the clouds. Long strides look for a cloud; inside one the steps are short,
// and from every step the light's way back to the sun is measured too.
import { AIR_GLSL } from './air.glsl';
import { FIELD_GLSL } from './cloudfield';

export const MARCH_GLSL = /* glsl */ `
${AIR_GLSL}
${FIELD_GLSL}
uniform vec3 uLow, uHigh, uFill, uBounce;
uniform vec4 uFlash;

float lobe(float c, float g) {
	return 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
}
/** Cloud between a point and the light, as loss. */
float shadeAt(vec3 p, float lod) {
	float sum = 0.0, from = 0.0, part = 30.0;
	for (int i = 0; i < 4; i++) {
		sum += cloudAt(p + uLightDir * (from + part * 0.5), lod + float(i) * 0.8, i < 1, 1.0) * part;
		from += part;
		part *= 2.8;
	}
	return sum * uStuff.y;
}
/** Light one step of cloud sends to the eye. */
vec3 glowAt(vec3 p, float d, float lod, float ahead) {
	float h = clamp((p.y - uSlab.x) / (uSlab.y - uSlab.x), 0.0, 1.0);
	float shade = shadeAt(p, lod);
	// Forward for the silver rim, a little back for the lit side; then what bounced around inside,
	// which gets far deeper than straight light and is weak where the cloud is thin.
	float straight = (lobe(ahead, 0.82) * 0.55 + lobe(ahead, -0.2) * 0.45) * exp(-shade);
	float round_ = 0.0795775 * 2.9 / (1.0 + 0.13 * shade);
	round_ *= 1.0 - 0.75 * exp(-2.0 * shade - d * 9.0) * (0.5 - 0.5 * ahead);
	vec3 light = mix(uLow, uHigh, h) * (straight + round_);
	light += uFill * (0.22 + 0.58 * h) + uBounce * 0.7 * (1.0 - h) * (1.0 - 0.5 * d);
	vec3 off = p - uFlash.xyz;
	return light + uFlash.w * vec3(0.72, 0.84, 1.0) / (0.12 + dot(off, off) / 1.1e6);
}
/**
 * Clouds along a ray up to a distance: their light, and in w what they let through. way is where
 * they are, so that the air in front of them and the last picture can be put in the right place.
 */
vec4 cloudsAlong(vec3 eye, vec3 dir, float most, float start, int steps, out float way) {
	way = 0.0;
	float y = abs(dir.y) < 1e-4 ? 1e-4 : dir.y;
	float a = (uSlab.x - eye.y) / y, b = (uSlab.y - eye.y) / y;
	float near = max(min(a, b), 0.0), far = min(max(a, b), min(most, near + 9000.0));
	if (far <= near || near > 34000.0) return vec4(0.0, 0.0, 0.0, 1.0);
	float ahead = dot(dir, uLightDir);
	float stride = (far - near) / 30.0;
	float t = near + stride * start, seen = 1.0, weight = 0.0, last = near;
	vec3 light = vec3(0.0);
	int calm = 0;
	bool inside = false;
	for (int i = 0; i < 160; i++) {
		if (i >= steps || t >= far || seen < 0.015) break;
		vec3 p = eye + dir * t;
		float lod = log2(max(t, 1.0) * uStuff.w / 47.0);
		float d = cloudAt(p, lod, inside, laneAt(p));
		// The deeper in the cloud, the less a step shows, and the longer it may be.
		float part = min(stride, (18.0 + t * 0.0045) * (128.0 / float(steps + 32)) * (2.0 - seen));
		if (!inside) {
			if (d <= 0.0) { last = t; t += stride; continue; }
			inside = true;
			calm = 0;
			t = max(last, t - stride) + part * start;
			continue;
		}
		if (d > 0.0) {
			calm = 0;
			float kept = exp(-d * uStuff.y * part);
			float gain = seen * (1.0 - kept);
			light += gain * glowAt(p, d, lod, ahead);
			way += gain * t;
			weight += gain;
			seen *= kept;
		} else if (++calm > 6) {
			inside = false;
			last = t;
		}
		t += part;
	}
	if (weight <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
	way /= weight;
	seen = seen < 0.02 ? 0.0 : seen;
	// Air between the eye and the cloud, for the part of the picture the cloud fills.
	vec3 body = throughAir(light / weight, eye, dir, way * 0.55);
	seen = mix(seen, 1.0, smoothstep(24000.0, 34000.0, near));
	return vec4(body * (1.0 - seen), seen);
}
`;
