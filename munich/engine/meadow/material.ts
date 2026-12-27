// The one lit material of everything small that stands in the grass: blades, flowers, leaves on the
// ground. Its corners are placed by the part's own GLSL; the light is the same for all: a thin leaf
// that shines on the side of the sun and lets light through on the other, deep in a sward or on top.
import { DoubleSide, MeshStandardMaterial, type Vector2, Vector3 } from 'three';
import { weathered } from '../surface';
import { FLOOR, RINGS, SHADOW } from './blade.glsl';
import { type Field, FIELD_GLSL } from './field';
import { lamp } from './lamp';
import { LIGHT_GLSL, MANY } from './light';
import { SWARD_GLSL, year } from './sward';

/** What blades and flowers need of the frame: the point they are placed from, and how wide a
 * pixel is a metre away. */
export const patch = {
	uBase: { value: new Vector3() },
	uPixel: { value: 0.001 }
};

/** Its own side near the eye, the average of all the sides leaves have far away. */
const LIGHT = /* glsl */ `
${LIGHT_GLSL}
void RE_Direct_Blade(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	float facing = dot(geometryNormal, directLight.direction);
	float between = dot(geometryViewDir, directLight.direction);
	vec3 own = facing > 0.0 ? bladeLeaf * facing : bladeThrough * -facing;
	vec3 all = 2.0 * leafScatter(bladeLeaf, bladeThrough, between);
	vec3 sun = directLight.color * vDeep.x;
	reflectedLight.directDiffuse += sun * RECIPROCAL_PI * mix(own, all, 0.25 + 0.6 * vDeep.z);
	// Light that went from leaf to leaf fills the sward: nearly half of what one sees of a lawn.
	reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * ${MANY} * vDeep.y
		* underSky(bladeLeaf, bladeThrough) * max(dot(bladeSky, directLight.direction), 0.0);
	vec3 gloss = facing > 0.0
		? facing * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material) : vec3(0.0);
	reflectedLight.directSpecular += sun * bladeWax
		* mix(gloss, vec3(2.0 * leafGloss(between) * RECIPROCAL_PI), vDeep.z * 0.8);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Blade
`;

/** Varyings every plant has: the way it faces, the way across it, how much sun and sky reach it
 * (x, y), how far it stands (z, 0 to 1), and how far it rises out of the snow (w). */
const VARYINGS = /* glsl */ `
varying vec3 vBlade, vSide;
varying vec4 vDeep;
varying float vSun;
`;

export type Growth = {
	key: string;
	/** Attributes and varyings of its own. */
	corners: string;
	varyings: string;
	/** Sets bladeAt (from uBase), bladeOut and the varyings. */
	place: string;
	/** Sets bladeLeaf, bladeThrough, bladeWax, and diffuseColor.a where it is cut out. */
	colour: string;
	cut?: boolean;
	head?: string;
};

export function growthMaterial(field: Field, many: { value: Vector2 }, by: Growth) {
	const material = new MeshStandardMaterial({ roughness: 0.42, side: DoubleSide });
	material.alphaToCoverage = by.cut ?? false;
	weathered(material, {
		soak: 0,
		film: 0.24,
		snow: false,
		head: `${VARYINGS}${by.varyings}
			vec3 bladeLeaf, bladeThrough;
			float bladeWax = 1.0;
			/** Up, as the camera has it. */
			vec3 bladeSky = vec3(0.0, 1.0, 0.0);
			${by.head ?? ''}`,
		colour: /* glsl */ `
			${by.colour}
			// Under the sky a leaf gets light from both sides.
			float bladeSnow = clamp(0.5 - vDeep.w, 0.0, 1.0);
			diffuseColor.rgb = mix((bladeLeaf + bladeThrough) * 0.62 * vDeep.y, vec3(0.8, 0.84, 0.9), bladeSnow);`,
		rough: 'roughnessFactor = mix(roughnessFactor, 0.85, bladeSnow);'
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, field.uniforms, year, patch, lamp, { uMany: many });
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute vec4 iSquare, iRing;
				uniform vec3 uBase, uMeadowEye, uLamp;
				uniform vec2 uMany, uWind;
				uniform float uPixel, uTime, uSnow, uWet;
				${VARYINGS}${by.varyings}
				#define PATCH(at) textureLod(uPatches, at, 0.0)
				${FIELD_GLSL}${SWARD_GLSL}${FLOOR}${RINGS}${SHADOW}
				${by.corners}`
			)
			.replace('#include <beginnormal_vertex>', `${by.place}\nvec3 objectNormal = bladeOut;`)
			.replace('#include <begin_vertex>', 'vec3 transformed = bladeAt;\nvBlade = bladeOut;');
		shader.fragmentShader = lit(shader.fragmentShader, by.cut ?? false);
	};
	material.customProgramCacheKey = () => `meadow ${by.key}`;
	return material;
}

function lit(fragment: string, cut: boolean): string {
	return (
		fragment
			.replace(
				'#include <lights_physical_pars_fragment>',
				`#include <lights_physical_pars_fragment>\n${LIGHT}`
			)
			.replace(
				'#include <normal_fragment_begin>',
				`#include <normal_fragment_begin>
				{
					// A blade is a gutter, not a board: its light runs across it.
					vec3 out_ = normalize(vBlade);
					if (dot(out_, cameraPosition - vCity) < 0.0) out_ = -out_;
					normal = normalize((viewMatrix * vec4(out_ + vSide * 0.55, 0.0)).xyz);
					nonPerturbedNormal = normal;
					bladeSky = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
				}`
			)
			// The sky lights grass from above, however its blades are turned.
			.replace(
				'#include <lights_fragment_maps>',
				`vec3 bladeNormal = geometryNormal;
				geometryNormal = normalize(mix(normal, bladeSky, 0.7));
				#include <lights_fragment_maps>
				geometryNormal = bladeNormal;`
			)
			.replace(
				'#include <aomap_fragment>',
				'reflectedLight.indirectSpecular *= vDeep.y * 0.5 * bladeWax;'
			)
			// How deep it stands is known better here than in the picture's own steps; alpha tells them.
			.replace(
				'#include <opaque_fragment>',
				`#include <opaque_fragment>
				${cut ? '' : 'gl_FragColor.a = mix(gl_FragColor.a, 1.0, 0.7);'}`
			)
			// Whether the sun reaches it is known from its corners.
			.replace(
				'#include <lights_fragment_begin>',
				`#define sunReaches(map, at) vSun\n#include <lights_fragment_begin>\n#undef sunReaches`
			)
	);
}
