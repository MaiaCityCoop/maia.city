// Any lit ground of the city becomes grass where it says so. The material keeps everything it can
// do; onGreen() only changes what is green: its colour, its unevenness, and above all how it sends
// the sun back, as a depth of leaves and not as a painted floor.
//
//   onGreen(material, field, 'IS_GREEN ? 1.0 : 0.0')   the ground's own GLSL says where, 0 to 1
//   onGreen(material, field)                           the grass asks its field for the border
import type { MeshStandardMaterial, WebGLRenderer } from 'three';
import { layerOf, loadPhotos, lookOf, PHOTO_GLSL, photos } from '../materials';
import { type Field, FIELD_GLSL } from './field';
import { LIGHT_GLSL, MANY } from './light';
import { SWARD_GLSL, year } from './sward';

const LAWN = lookOf('lawn');

const GROUND = /* glsl */ `
uniform vec3 uMeadowEye;
uniform float uMeadowReach;
struct Turf {
	/** One leaf, what shines through it, and what the whole layer returns to an even sky. */
	vec3 leaf, through, sky;
	/** What lies there without grass, how much of the ground is grass, and how deep it is. */
	vec3 earth;
	float cover, thick;
	/** Share of sun and sky that reaches it: between drawn blades the floor lies in their shade. */
	float under, dim;
	vec3 up;
	float snow, rough;
};
Turf turf;
float turfOn = 0.0;

/** Trodden soil over gravel, as everywhere on the Munich plain: grey-brown, with small stones. */
vec3 soil(vec2 p, float px, float damp) {
	vec4 a = PATCH(p / 3.1), b = PATCH(mat2(0.8, -0.6, 0.6, 0.8) * p / 0.53);
	vec3 c = mix(vec3(0.145, 0.108, 0.072), vec3(0.235, 0.19, 0.138), a.g * 0.55 + a.b * 0.45);
	float stones = smoothstep(0.8, 0.95, b.r) * smoothstep(0.03, 0.006, px);
	c = mix(c, vec3(0.3, 0.28, 0.25) * (0.7 + 0.6 * b.g), stones * 0.7);
	return c * (1.0 - 0.5 * max(damp, uWet)) * (0.82 + 0.36 * b.b);
}

void growTurf(vec3 at, vec3 up) {
	vec2 p = at.xz;
	Green g = greenAt(p);
	Sward s = swardAt(p, g);
	float d = distance(at, uMeadowEye);
	vec2 wide = fwidth(p);
	float px = max(wide.x, wide.y);
	CityPhoto photo = cityPhoto(${layerOf('lawn')}, p / ${LAWN.metres.toFixed(2)}, vec2(${LAWN.jump![0].toFixed(6)}));
	float grain_ = photoLight(photo.tone);
	turf.leaf = mix(s.leaf, s.straw, s.dead * 0.8);
	turf.through = mix(s.through, s.straw * 0.35, s.dead * 0.8);
	// Flowers too small to be drawn still lighten their patch.
	vec4 wild, others;
	bloomAt(p, g, s, wild, others);
	float far_ = smoothstep(uMeadowReach * 0.3, uMeadowReach * 0.75, d);
	vec3 petals = vec3(0.8) * (wild.x * 0.0004 + others.w * 0.001) + vec3(0.75, 0.45, 0.01) * wild.y * 0.0012
		+ vec3(0.6, 0.5, 0.52) * wild.w * 0.0004 + vec3(0.32, 0.17, 0.045) * min(others.z * 0.0028, 0.5);
	turf.leaf += petals * far_;
	turf.leaf = mix(turf.leaf, vec3(0.3, 0.17, 0.14), min(others.y * 0.0035, 0.4) * far_);
	// Turf is no carpet: it stands in bunches two fingers wide, with dark gaps that hold old straw.
	// From a few metres on the picture's own smaller sizes even that out.
	vec4 bunch = patchApart(mat2(0.36, -0.93, 0.93, 0.36) * p, 0.46);
	float lit = 1.0 + (0.95 * (bunch.g - 0.5) + 1.3 * (bunch.b - 0.5)) * smoothstep(0.0, 0.5, s.cover);
	vec3 tone = mix(vec3(1.0), photo.tone, 0.9) * vec3(lit * 1.02, lit, lit * 0.95);
	turf.leaf *= tone * (1.0 - 0.28 * uWet);
	turf.through *= tone * (1.0 - 0.2 * uWet);
	// In the shade of a crown moss takes over where grass gives up.
	float moss = smoothstep(0.35, 0.8, g.shade + (PATCH(p / 5.7).g - 0.5) * 0.7) * (1.0 - 0.6 * g.wear);
	vec3 earth = soil(p, px, g.damp);
	// It lies in cushions between bare spots and old leaves, never as an even coat of green.
	float cushion = smoothstep(0.32, 0.62, PATCH(p / 1.7).g * 0.5 + PATCH(p / 0.37).r * 0.3 + grain_ * 0.25);
	turf.earth = mix(earth, vec3(0.068, 0.076, 0.025) * (0.35 + 1.2 * grain_), moss * (0.2 + 0.6 * cushion));
	// Where grass is thin it stands in single tufts; from far that is an even mixture again.
	float bit = mix(PATCH(p / 0.83).g, grain_ * 0.6, 0.3);
	turf.cover = mix(smoothstep(-0.16, 0.16, s.cover - 0.08 - 0.84 * bit), s.cover, smoothstep(0.004, 0.03, px));
	turf.thick = 1.5 * s.cover * (1.0 - 0.5 * smoothstep(0.1, 0.5, g.wear));
	// Thatch: what one sees between blades is mostly last year's.
	float near_ = 1.0 - smoothstep(uMeadowReach * 0.07, uMeadowReach * 0.3, d);
	near_ *= smoothstep(0.03, 0.08, s.tall);
	turf.under = near_ * s.cover;
	turf.earth = mix(turf.earth, mix(earth * 0.7, s.straw * 0.6, 0.55), turf.under);
	turf.leaf = mix(turf.leaf, mix(turf.leaf, s.straw * 0.8, 0.4 * s.litter), turf.under);
	turf.dim = mix(1.0, 0.9, turf.under);
	turf.sky = underSky(turf.leaf, turf.through);
	// Tufts and hollows lean the whole layer; their own size is that of the grass.
	const float STEP_ = 0.06;
	vec2 q = mat2(0.6, -0.8, 0.8, 0.6) * p / 7.9;
	float here = PATCH(q).a + 0.35 * PATCH(q * 5.0).r;
	vec2 slope = vec2(PATCH(q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(STEP_, 0.0) / 7.9).a
			+ 0.35 * PATCH((q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(STEP_, 0.0) / 7.9) * 5.0).r - here,
		PATCH(q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(0.0, STEP_) / 7.9).a
			+ 0.35 * PATCH((q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(0.0, STEP_) / 7.9) * 5.0).r - here) / STEP_;
	slope *= s.tall * 0.28;
	slope += photo.lean * vec2(-1.0, 1.0) * 0.35 * smoothstep(0.08, 0.02, px);
	turf.up = normalize(up - vec3(slope.x, 0.0, slope.y));
	// Lines of the mower: laid away from the eye they shine, laid towards it they are dark.
	if (g.mow > 0.0) {
		float way = (g.mow * 255.0 - 1.0) / 254.0 * 3.14159265;
		vec2 to = normalize(p - uMeadowEye.xz + 1e-3);
		float laid = s.line * dot(to, vec2(cos(way), sin(way)));
		turf.leaf *= 1.0 + 0.16 * laid;
		turf.sky *= 1.0 + 0.16 * laid;
	}
	float lying = snowDeep(p);
	turf.snow = smoothstep(0.0, mix(0.34, 0.12, turf.under), lying / (s.tall * s.cover + 0.012));
	float frost = uFrost * (1.0 - 0.8 * g.shade) * 0.5;
	turf.leaf = mix(turf.leaf, vec3(0.55, 0.61, 0.67), frost * 0.7);
	turf.sky = mix(turf.sky, vec3(0.42, 0.47, 0.53), frost * 0.7);
	turf.earth = mix(turf.earth, vec3(0.45, 0.48, 0.52), frost * 0.4);
	turf.rough = mix(0.96, 0.72, uWet * (1.0 - s.cover));
}
/** The layer's answer to a lamp, over pi and the lamp's own colour. */
vec3 turfLit(vec3 toLamp, vec3 toEye, vec3 up) {
	float sun = max(dot(up, toLamp), 0.0), eye = max(dot(up, toEye), 0.03);
	float between = dot(toLamp, toEye);
	// With the sun in one's back no leaf's shadow is seen.
	float back = 1.0 + 0.55 * exp((between - 1.0) * 9.0);
	vec3 layer = 2.0 * (leafScatter(turf.leaf, turf.through, between) * back + leafGloss(between) * (1.0 - 0.4 * turf.under))
		* leafDepth(sun, eye);
	// Many times scattered light comes out as evenly as it would from a sheet.
	layer += turf.sky * ${MANY} * sun;
	float reached = mix(1.0, exp(-0.25 * turf.thick / max(sun, 0.3)) * 0.4 + 0.6, turf.under);
	vec3 lit = mix(turf.earth * sun, layer, turf.cover) * reached;
	return mix(lit, vec3(0.84, 0.87, 0.92) * sun, turf.snow);
}
`;

const COLOUR = (on: string) => /* glsl */ `
	turfOn = clamp(${on}, 0.0, 1.0);
	if (turfOn > 0.0) {
		growTurf(vCity, normalize(vUpward));
		vec3 even = mix(turf.earth, turf.sky, turf.cover) * turf.dim;
		even = mix(even, vec3(0.84, 0.87, 0.92), turf.snow);
		diffuseColor.rgb = mix(diffuseColor.rgb, even, turfOn);
	}
`;

const DIRECT = /* glsl */ `
void RE_Direct_Turf(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	if (turfOn < 1.0) {
		IncidentLight rest = directLight;
		rest.color *= 1.0 - turfOn;
		RE_Direct_Physical(rest, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
	}
	if (turfOn > 0.0) reflectedLight.directDiffuse += directLight.color * turfOn * RECIPROCAL_PI
		* turfLit(directLight.direction, geometryViewDir, normalize((viewMatrix * vec4(turf.up, 0.0)).xyz));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Turf
`;

/** `own` is GLSL that says how much of a point is green; it may read all the material knows. */
export function onGreen<M extends MeshStandardMaterial>(
	material: M,
	field: Field,
	own = 'smoothstep(-0.02, 0.02, greenAt(vCity.xz).edge)',
	reach = { value: 64 }
): M {
	const before = material.onBeforeCompile;
	const key = material.customProgramCacheKey;
	material.onBeforeCompile = (shader, renderer: WebGLRenderer | undefined) => {
		before.call(material, shader, renderer as WebGLRenderer);
		if (renderer) void loadPhotos(renderer);
		Object.assign(shader.uniforms, photos, field.uniforms, year, { uMeadowReach: reach });
		// A ground that already paints with the photographs brings their GLSL along.
		const photo = shader.fragmentShader.includes(PHOTO_GLSL) ? '' : PHOTO_GLSL;
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'void main() {',
				`#define PATCH(at) texture2D(uPatches, at)
				${photo}${FIELD_GLSL}${SWARD_GLSL}${LIGHT_GLSL}${GROUND}${DIRECT}
				void main() {`
			)
			.replace(
				'#include <roughnessmap_fragment>',
				`${COLOUR(own)}\n#include <roughnessmap_fragment>`
			)
			.replace(
				'#include <lights_physical_fragment>',
				'if (turfOn > 0.0) roughnessFactor = mix(roughnessFactor, mix(turf.rough, 0.9, turf.snow), turfOn);\n#include <lights_physical_fragment>'
			)
			// Leaves mirror little of the sky, and what hides it from them is worked out above, better
			// than the picture's own steps can see it: alpha tells those how much to leave alone.
			.replace(
				'#include <aomap_fragment>',
				'#include <aomap_fragment>\n reflectedLight.indirectSpecular *= 1.0 - 0.5 * turfOn * turf.cover;'
			)
			.replace(
				'#include <opaque_fragment>',
				'#include <opaque_fragment>\n gl_FragColor.a = mix(gl_FragColor.a, 1.0, 0.7 * turfOn * turf.cover);'
			);
	};
	material.customProgramCacheKey = () => `${key.call(material)} green ${own}`;
	return material;
}
