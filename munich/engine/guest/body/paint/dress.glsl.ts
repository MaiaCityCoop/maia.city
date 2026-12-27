// The colours of skin, nails and cloth. Skin is worked out from what it is made of: blood under a
// pale felt of fibres, and over it the brown that everybody has more or less of.
import { FOLDS, THREADS } from './cloth.glsl';

export const DRESS = /* glsl */ `
#define THREADS ${THREADS}
#define FOLDS ${FOLDS}
varying vec2 vMap;
varying float vDeep;
uniform sampler2D tRelief, tTone;
uniform vec4 uSkin;
uniform highp sampler2DArray tCloth;
uniform vec3 uTint[8];
/** Weave, height of the threads, roughness, fuzz. */
uniform vec4 uWear[8];
uniform vec4 uPolish;
int bodyWear = 0;
vec4 bodyCloth = vec4(0.5), bodyFold = vec4(0.5);
float bodyHollow = 1.0;
vec4 bodyRelief = vec4(0.5, 0.5, 1.0, 1.0);

vec3 skinColour(float blood, float brown) {
	vec3 felt = mix(vec3(0.74, 0.57, 0.47), vec3(0.62, 0.262, 0.2), clamp(blood * uSkin.y, 0.0, 1.3));
	// A palm has little of it, however dark its back is.
	float much = uSkin.x * max(0.08, 2.79 * brown - 0.45);
	vec3 brownness = exp(-much * vec3(1.55, 2.75, 3.7));
	return felt * brownness + 0.012 * much;
}
vec3 nailColour(vec4 tone) {
	vec3 bed = skinColour(tone.r + 0.08, 0.35) * vec3(1.06, 0.98, 1.0);
	vec3 white = vec3(0.6, 0.555, 0.47);
	vec3 bare = mix(bed, white, tone.b * 0.82);
	return mix(bare, uPolish.rgb, uPolish.a);
}
/** The frame of a picture on a surface, from how both change across the screen. */
mat3 frameOf(vec3 at, vec3 out1, vec2 map) {
	vec3 q0 = dFdx(at), q1 = dFdy(at);
	vec2 s0 = dFdx(map), s1 = dFdy(map);
	vec3 a = cross(q1, out1), b = cross(out1, q0);
	vec3 t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y;
	return mat3(t * inversesqrt(max(dot(t, t), 1e-20)), u * inversesqrt(max(dot(u, u), 1e-20)), out1);
}
`;

export const COLOUR = /* glsl */ `
	bodySkin = vStuff < 0.5 ? 1.0 : 0.0;
	bodyDeep = vDeep;
	bodyFuzz = 0.0;
	vec4 bodyTone = vec4(0.5);
	if (vStuff < 1.5) {
		bodyRelief = texture2D(tRelief, vMap);
		bodyTone = texture2D(tTone, vMap);
		bodyHollow = bodyRelief.b;
		if (vStuff < 0.5) {
			diffuseColor.rgb = skinColour(bodyTone.r, bodyTone.g);
			diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.92, 0.96), bodyTone.b * uSkin.w);
		} else diffuseColor.rgb = nailColour(bodyTone);
	} else {
		bodyWear = clamp(int(vStuff + 0.5) - 2, 0, 7);
		vec4 wear = uWear[bodyWear];
		bodyCloth = texture(tCloth, vec3(vMap / THREADS, wear.x));
		bodyFold = texture(tCloth, vec3(vMap / FOLDS, 4.0));
		diffuseColor.rgb = uTint[bodyWear] * bodyCloth.a * 1.25;
		bodyFuzz = wear.w;
		bodyHollow = mix(1.0, 0.62 + 0.38 * bodyCloth.b, wear.y);
	}
`;
export const ROUGH = /* glsl */ `
	roughnessFactor = vStuff < 1.5 ? bodyTone.a : uWear[bodyWear].z;
	if (vStuff > 0.5 && vStuff < 1.5) roughnessFactor = mix(roughnessFactor, 0.14, uPolish.a);
`;
export const BUMPS = /* glsl */ `
	bodySmooth = normal;
	if (vStuff < 1.5) {
		vec3 lean = vec3(bodyRelief.xy * 2.0 - 1.0, 0.0);
		lean.z = sqrt(max(1.0 - dot(lean.xy, lean.xy), 0.05));
		normal = normalize(frameOf(-vViewPosition, normal, vMap) * lean);
	} else if (vStuff < 7.5 || vStuff > 8.5) {
		vec2 fold = (bodyFold.xy * 2.0 - 1.0) * vDeep * 2.2;
		vec2 thread = (bodyCloth.xy * 2.0 - 1.0) * uWear[bodyWear].y;
		mat3 frame = frameOf(-vViewPosition, normal, vMap);
		bodySmooth = normalize(frame * vec3(fold, 1.0));
		normal = normalize(frame * vec3(fold + thread, 1.0));
	}
`;
