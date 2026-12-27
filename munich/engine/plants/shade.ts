// How plants are lit and moved. One material draws leaves and wood of every living tree; the same
// placing code runs in the shadow pass and in the pictures for far trees, so all three agree.
import {
	type DataArrayTexture,
	DoubleSide,
	MeshDepthMaterial,
	MeshStandardMaterial,
	type Texture,
	Vector2,
	Vector3,
	Vector4
} from 'three';
import { shared, weathered, type Weathering } from '../surface';
import { KEEP } from './model';
import { SPECIES } from './species';

/** What the plants' shaders share; stand.ts sets them once per frame. */
export const plants = {
	uLeaves: { value: null as DataArrayTexture | null },
	uTime: shared.uTime,
	uWind: shared.uWind,
	uSun: shared.uSun,
	/** The viewer, also while the shadow map is drawn from the sun. */
	uEye: { value: new Vector3() },
	/** Towards the light that throws the shadows: the sun, or the moon at night. */
	uLamp: { value: new Vector3(0, 1, 0) },
	/** Metres: sprays start to be left out, only the far tree is left, pictures begin, no tree is left. */
	uReach: { value: new Vector4(20, 45, 110, 130) },
	/** Pictures of the far trees: colour with mask, and the direction the crown faces. */
	uFar: { value: null as Texture | null },
	uFarFace: { value: null as Texture | null },
	uSheet: { value: new Vector2(1, 1) },
	/** 1 while the trees carry leaves that light can shine through. */
	uLeafy: { value: 1 }
};

export const DITHER = /* glsl */ `
/** A direction that faces up as much as given; it tells the weather how much snow may lie. */
vec3 plantLies(float up) { return vec3(sqrt(max(1.0 - up * up, 0.0)), up, 0.0); }
float plantDither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/** Puts a model's vertex in the city: plantAt and plantUp are in world space. */
const PLACE = /* glsl */ `
	float plantFar = distance(uEye, iPlace.xyz);
	float plantLoss = smoothstep(uReach.x, uReach.y, plantFar);
	#ifdef PLANT_COARSE
		plantLoss = 1.0;
	#endif
	float plantShare = mix(1.12, ${KEEP.toFixed(2)}, plantLoss);
	float plantRank = sway.z;
	// Sprays shrink away one after the other; the ones that stay grow to cover the crown.
	float plantSize = clamp((plantShare - plantRank) / 0.1 + step(plantRank, ${KEEP.toFixed(2)}), 0.0, 1.0)
		* mix(1.0, 1.38, plantLoss);
	vec3 plantScale = vec3(iShape.x, iShape.y, iShape.x);
	vec3 plantAt = (hub + (position - hub) * plantSize) * plantScale;
	float plantTurnS = sin(iPlace.w), plantTurnC = cos(iPlace.w);
	mat3 plantTurn = mat3(plantTurnC, 0.0, -plantTurnS, 0.0, 1.0, 0.0, plantTurnS, 0.0, plantTurnC);
	plantAt = plantTurn * plantAt;
	vec3 plantUp = normalize(plantTurn * (normal / plantScale));
	{
		float speed = length(uWind);
		vec2 to = uWind / max(speed, 0.01);
		float where = iShape.z * 6.28;
		// Gusts travel over the city with the wind.
		float gust = 0.55 + 0.3 * sin(uTime * 0.7 - dot(iPlace.xz, to) * 0.045)
			+ 0.15 * sin(uTime * 1.9 - dot(iPlace.xz, to) * 0.11 + where);
		float high = plantAt.y / 15.0;
		vec2 trunk = to * speed * speed * 0.0021 * high * high * (gust + 0.25 * sin(uTime * 1.3 + where));
		float phase = sway.x * 6.28 + where;
		float limb = sway.y * min(speed, 18.0) * 0.011 * (0.4 + gust);
		vec3 swing = vec3(to.x * sin(uTime * 1.7 + phase), 0.7 * sin(uTime * 2.3 + phase * 1.7),
			to.y * sin(uTime * 1.7 + phase + 0.9)) * limb;
		vec3 corner = position - hub;
		float flutter = sin(uTime * (4.5 + 3.0 * sway.x) + dot(hub, vec3(2.1, 1.7, 2.9)) + corner.x * 5.0)
			* min(speed, 14.0) * 0.011 * length(corner);
		plantAt += vec3(trunk.x, 0.0, trunk.y) + swing + plantUp * flutter;
	}
	plantAt += iPlace.xyz;
`;

const ATTRIBUTES = /* glsl */ `
attribute vec3 hub;
attribute vec3 leaf;
attribute vec4 tint;
attribute vec4 sway;
attribute vec4 iPlace;
attribute vec4 iShape;
attribute vec3 iHue;
uniform vec3 uEye;
uniform vec4 uReach;
uniform float uTime;
uniform vec2 uWind;
`;

/** Tone and mask of a leaf picture. Far away the mask would thin out, so it is raised again. */
const MASK = /* glsl */ `
	// A little sharper than usual: single leaves should still glitter at thirty metres.
	vec2 plantTexel = texture(uLeaves, vLeaf, -1.25).rg;
	vec2 plantStep = max(abs(dFdx(vLeaf.xy)), abs(dFdy(vLeaf.xy))) * 215.0;
	float plantMip = max(log2(max(max(plantStep.x, plantStep.y), 1e-4)), 0.0);
	float plantMask = plantTexel.g * (1.0 + plantMip * 0.17);
`;

/** Leaves take light from both sides: soft over the edge, and bright against the sun. */
const LEAF_LIGHT = /* glsl */ `
#undef RE_Direct
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir,
		geometryClearcoatNormal, material, reflectedLight);
	float facing = dot(geometryNormal, directLight.direction);
	float wrapped = max(facing + 0.45, 0.0) / 1.45;
	float against = pow(saturate(dot(-geometryViewDir, directLight.direction)), 4.0);
	vec3 through = material.diffuseColor * vec3(1.15, 1.16, 0.58);
	reflectedLight.directDiffuse += plantLeaf * directLight.color * RECIPROCAL_PI * (
		material.diffuseColor * (wrapped - saturate(facing)) * 0.7
		+ through * (0.3 + 1.5 * against) * saturate(0.8 - 0.3 * facing) * (0.35 + 0.65 * plantLight));
}
#define RE_Direct RE_Direct_Leaf
`;

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

/** weathered(), then the plants' own changes on top of it. */
export function planted(
	material: MeshStandardMaterial,
	weather: Weathering,
	key: string,
	vertex: { head: string; place: string; end?: string }
): MeshStandardMaterial {
	weathered(material, weather);
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader: Shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, plants);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nuniform vec3 uLamp;\n${vertex.head}`)
			.replace('#include <beginnormal_vertex>', `${vertex.place}\n vec3 objectNormal = plantUp;`)
			.replace('#include <begin_vertex>', 'vec3 transformed = plantAt;')
			// A crown would shade itself with its own flat shadow picture: look from its sunny side.
			.replace(
				'#include <worldpos_vertex>',
				`#include <worldpos_vertex>
				#ifdef USE_SHADOWMAP
					worldPosition.xyz += uLamp * plantClear;
				#endif
				${vertex.end ?? ''}`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <lights_physical_pars_fragment>',
				`#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`
			)
			.replace(
				'#include <normal_fragment_begin>',
				`#include <normal_fragment_begin>
				normal = normalize((viewMatrix * vec4(plantUpward, 0.0)).xyz);
				nonPerturbedNormal = normal;`
			)
			.replace(
				'#include <aomap_fragment>',
				`reflectedLight.indirectDiffuse *= 0.3 + 0.7 * plantLight;
				reflectedLight.indirectSpecular *= plantLight * plantLight;
				reflectedLight.directDiffuse *= 0.4 + 0.6 * plantLight;
				reflectedLight.directSpecular *= plantLight;`
			);
	};
	material.customProgramCacheKey = () => key;
	return material;
}

export function treeMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.78, side: DoubleSide });
	material.alphaToCoverage = true;
	return planted(
		material,
		{
			soak: 0.22,
			film: 0.58,
			head: /* glsl */ `
				uniform mediump sampler2DArray uLeaves;
				uniform vec4 uReach;
				varying vec3 vLeaf;
				varying vec4 vTint;
				varying vec2 vPlant;
				varying vec3 vFacing;
				vec3 plantUpward = vec3(0.0, 1.0, 0.0);
				vec3 plantLying = vec3(0.0, 1.0, 0.0);
				float plantLeaf = 0.0;
				float plantLight = 1.0;
				${DITHER}
				#define vUpward plantLying`,
			colour: /* glsl */ `
				${MASK}
				plantUpward = normalize(vFacing);
				plantLeaf = vTint.a;
				plantLight = vPlant.x;
				// Little snow stays on thin twigs; a snowfall covers them too.
				plantLying = plantLies(plantLeaf < 0.4 && vLeaf.z < ${SPECIES.length - 0.5}
					? plantUpward.y * (0.3 + 0.25 * uSnow) + 0.3 * uSnow
					: min(plantUpward.y + 0.12 * uSnow, 1.0));
				// A card seen from its edge would be a green blade.
				vec3 plantFlat = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
				if (vLeaf.z < ${SPECIES.length - 0.5})
					plantMask *= smoothstep(0.1, 0.32, abs(dot(plantFlat, normalize(vViewPosition))));
				// Leaves have an edge; bare twigs are finer than a pixel and stay a haze.
				plantMask = plantLeaf > 0.4
					? clamp((plantMask - 0.42) / max(fwidth(plantMask), 0.02) + 0.5, 0.0, 1.0)
					: min(plantTexel.g * 1.6, 1.0);
				if (plantMask < 0.05 || plantDither(gl_FragCoord.xy) < vPlant.y) discard;
				diffuseColor = vec4(vTint.rgb * vTint.rgb * (0.35 + 1.05 * plantTexel.r), plantMask);`
		},
		'plants-tree',
		{
			head: `${ATTRIBUTES}
				varying vec3 vLeaf;
				varying vec4 vTint;
				varying vec2 vPlant;
				varying vec3 vFacing;`,
			place: `${PLACE}
				vLeaf = leaf;
				vFacing = plantUp;
				vTint = vec4(tint.rgb * mix(vec3(1.0), iHue, tint.a), tint.a);
				vPlant = vec2(sway.w, smoothstep(uReach.z, uReach.w, plantFar));
				float plantClear = plantLoss * iShape.w;`
		}
	);
}

/** The same trees as seen from the sun. */
export function treeDepth(): MeshDepthMaterial {
	const material = new MeshDepthMaterial({ side: DoubleSide });
	material.defines = { PLANT_COARSE: 1 };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, plants);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${ATTRIBUTES}\nvarying vec3 vLeaf;`)
			.replace('#include <begin_vertex>', `${PLACE}\n vLeaf = leaf;\n vec3 transformed = plantAt;`);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				'#include <common>\nuniform mediump sampler2DArray uLeaves;\nvarying vec3 vLeaf;'
			)
			.replace('#include <map_fragment>', `${MASK}\n if (plantMask < 0.42) discard;`);
	};
	material.customProgramCacheKey = () => 'plants-tree-depth';
	return material;
}
