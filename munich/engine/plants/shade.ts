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
import { sways } from '../render/gather/movers';
import { shared, weathered, type Weathering } from '../surface';
import { BARK, CROWN, CROWN_LIGHT, CROWN_SHADE, LEAF_TILT, TONE } from './light';
import { KEEP } from './model';
import { SPECIES } from './species';

/** From here on a layer of the pictures is no bark any more. */
const BARKS_END = 3.5;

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
	/** No stand goes farther than this, whatever its own reach (stand.ts) is. The lake's mirror sets it
	 * to nothing for a moment and so sees nothing but pictures of trees. */
	uReach: { value: new Vector4(1e6, 1e6, 1e6, 1e6) },
	/** Pictures of the far trees: colour with mask, and the direction the crown faces. */
	uFar: { value: null as Texture | null },
	uFarFace: { value: null as Texture | null },
	uSheet: { value: new Vector2(1, 1) },
	/** 1 while the trees carry leaves that light can shine through. */
	uLeafy: { value: 1 }
};

/** Metres from which a stand leaves out sprays, draws the far tree only, starts with pictures, and
 * has no living tree any more. Every stand has its own: a crowded one stops earlier. */
export type Reach = { uOwn: { value: Vector4 } };
export const REACH = /* glsl */ `
uniform vec4 uReach, uOwn;
#define plantReach min(uOwn, uReach)
`;

export const DITHER = /* glsl */ `
/** A direction that faces up as much as given; it tells the weather how much snow may lie. */
vec3 plantLies(float up) { return vec3(sqrt(max(1.0 - up * up, 0.0)), up, 0.0); }
float plantDither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
/** Which of the two shows at a pixel while a living tree gives way to its picture: a grain without a
 * pattern, because an even grid of dots is seen against the sky. */
float plantSplit(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
`;

/** Puts a model's vertex in the city: plantAt and plantUp are in world space. */
const PLACE = /* glsl */ `
	float plantFar = distance(uEye, iPlace.xyz);
	float plantLoss = smoothstep(plantReach.x, plantReach.y, plantFar);
	#ifdef PLANT_COARSE
		plantLoss = 1.0;
	#endif
	float plantShare = mix(1.12, ${KEEP.toFixed(2)}, plantLoss);
	float plantRank = sway.z;
	// Sprays shrink away one after the other; the ones that stay grow to cover the crown.
	float plantSize = clamp((plantShare - plantRank) / 0.1 + step(plantRank, ${KEEP.toFixed(2)}), 0.0, 1.0)
		* mix(1.0, 1.38, plantLoss);
	// Half of the trees are the mirror image of the others.
	vec3 plantScale = vec3(iShape.x * plantHand(iShape.z), iShape.y, iShape.x);
	vec3 plantAt = (hub + (position - hub) * plantSize) * plantScale;
	float plantTurnS = sin(iPlace.w), plantTurnC = cos(iPlace.w);
	mat3 plantTurn = mat3(plantTurnC, 0.0, -plantTurnS, 0.0, 1.0, 0.0, plantTurnS, 0.0, plantTurnC);
	plantAt = plantTurn * plantAt;
	vec3 plantUp = normalize(plantTurn * (normal / plantScale));
	// The thinnest wood is finer than a pixel and would break into dashes: it keeps half of one.
	plantAt += plantUp * min(plantFar, 60.0) * 0.0003
		* step(${(SPECIES.length - 0.5).toFixed(1)}, leaf.z) * step(leaf.z, ${(SPECIES.length + BARKS_END).toFixed(1)});
	float plantFoot = plantAt.y;
	vec3 plantEgg = plantAt - vec3(0.0, iTall * 0.58, 0.0);
	plantAt.xz += plantLean(iShape.z) * plantAt.y;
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
attribute float iTall;
uniform vec3 uEye;
${REACH}
uniform float uTime;
uniform vec2 uWind;
${CROWN}
`;

/** How fast a spray goes to and fro in PLACE, in metres a second, and a leaf at its end; the wood
 * they hang on hardly does. */
const SWINGS = `(leaf.z < ${(SPECIES.length - 0.5).toFixed(1)}
	? min(length(uWind), 18.0) * 0.011 * (sway.y * 2.0 + length(position - hub) * 6.0) : 0.0)`;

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

const LEAF_SHADE = /* glsl */ `
reflectedLight.indirectDiffuse *= 0.3 + 0.7 * plantLight;
reflectedLight.indirectSpecular *= plantLight * plantLight;
reflectedLight.directDiffuse *= 0.4 + 0.6 * plantLight;
reflectedLight.directSpecular *= plantLight;`;

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

/** weathered(), then the plants' own changes on top of it. */
export function planted(
	material: MeshStandardMaterial,
	weather: Weathering,
	key: string,
	/** `crown`: lit as a whole tree, with a depth of its own (light.ts). */
	vertex: { head: string; place: string; end?: string; crown?: boolean },
	own?: Reach
): MeshStandardMaterial {
	weathered(material, weather);
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader: Shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, plants, own);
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
				`#include <lights_physical_pars_fragment>\n${vertex.crown ? CROWN_LIGHT : LEAF_LIGHT}`
			)
			.replace(
				'#include <normal_fragment_begin>',
				`#include <normal_fragment_begin>
				normal = normalize((viewMatrix * vec4(plantUpward, 0.0)).xyz);
				nonPerturbedNormal = normal;`
			)
			.replace('#include <aomap_fragment>', vertex.crown ? CROWN_SHADE : LEAF_SHADE);
	};
	material.customProgramCacheKey = () => key;
	return material;
}

export function treeMaterial(own: Reach): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.78, side: DoubleSide });
	material.alphaToCoverage = true;
	sways(material, SWINGS, 'distance(uEye, iPlace.xyz)');
	return planted(
		material,
		{
			soak: 0.22,
			film: 0.58,
			head: /* glsl */ `
				uniform mediump sampler2DArray uLeaves;
				uniform float uLeafy;
				varying vec3 vLeaf;
				varying vec4 vTint, vPlant;
				varying vec3 vFacing;
				vec3 plantUpward = vec3(0.0, 1.0, 0.0);
				vec3 plantLying = vec3(0.0, 1.0, 0.0);
				float plantLeaf = 0.0;
				float plantLight = 1.0;
				float plantSunny = 1.0;
				${DITHER}
				${TONE}
				const float plantFirstBark = ${SPECIES.length.toFixed(1)};
				#define vUpward plantLying`,
			rough: 'roughnessFactor = mix(roughnessFactor, 0.52, plantLeaf);',
			colour: /* glsl */ `
				${MASK}
				plantUpward = normalize(vFacing);
				plantLeaf = vTint.a;
				plantLight = vPlant.x;
				plantSunny = vPlant.w;
				bool plantCard = vLeaf.z < ${SPECIES.length - 0.5} || vLeaf.z > ${SPECIES.length + BARKS_END};
				// Little snow stays on thin twigs; a snowfall covers them too, and it bends a spruce down.
				float plantCrest = smoothstep(0.0, 0.2, -dFdy(plantTexel.g));
				bool plantNeedle = abs(vLeaf.z - ${SPECIES.indexOf('spruce').toFixed(1)}) < 0.5;
				plantLying = plantLies(plantLeaf < 0.4 && plantCard
					? 0.2 + 0.2 * plantUpward.y + (0.12 + 0.6 * plantCrest) * uSnow
					: min(plantUpward.y + (plantNeedle ? 0.5 * plantTexel.r : 0.12) * uSnow, 1.0));
				// A card seen from its edge would be a green blade.
				vec3 plantFlat = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
				if (plantCard)
					plantMask *= smoothstep(0.1, 0.32, abs(dot(plantFlat, normalize(vViewPosition))));
				// Leaves have an edge. Bare twigs are lines as long as a pixel can show one, and thin out
				// into a haze where many share it.
				plantMask = plantLeaf > 0.4
					? clamp((plantMask - 0.42) / max(fwidth(plantMask), 0.02) + 0.5, 0.0, 1.0)
					: clamp((plantTexel.g * (1.0 + 0.12 * plantMip) - 0.07) * 1.25, 0.0, 1.0);
				if (plantMask < 0.05 || plantSplit(gl_FragCoord.xy) < vPlant.y) discard;
				diffuseColor = vec4(vTint.rgb * vTint.rgb * plantTone(plantCard ? plantGrain(plantTexel.r, plantMip) : plantTexel.r), plantMask);
				if (plantCard) { ${LEAF_TILT} } else { ${BARK} }`
		},
		'plants-tree',
		{
			crown: true,
			head: `${ATTRIBUTES}
				uniform float uLeafy;
				varying vec3 vLeaf;
				varying vec4 vTint, vPlant;
				varying vec3 vFacing;`,
			place: `${PLACE}
				vLeaf = leaf;
				vFacing = plantUp;
				vTint = vec4(tint.rgb * mix(vec3(1.0), iHue, tint.a), tint.a);
				vec2 plantSize2 = vec2(iShape.w, iTall * 0.44);
				// Near by the shadow map knows every spray; from afar the crown counts as one egg.
				float plantSunny = mix(1.0, plantLit(plantEgg, plantSize2, uLamp, uLeafy), 0.3 + 0.7 * plantLoss);
				// Wood has no light of its own in the model: inside a crown in leaf it is dark.
				// Without its leaves a crown lets the sky in down to the trunk.
				float plantOpen = tint.a > 0.4 ? sway.w
					: leaf.z < ${SPECIES.length - 0.5} ? mix(0.85, sway.w, uLeafy)
					: sway.w * (0.5 + 0.5 * plantLit(plantEgg, plantSize2, vec3(0.0, 1.0, 0.0), uLeafy));
				vPlant = vec4(plantOpen, smoothstep(plantReach.z, plantReach.w, plantFar), plantFoot, plantSunny);
				// The outer leaves are in the sun although the coarse shadow of the crown lies on them.
				float plantClear = mix(min(1.5, iShape.w * 0.32), iShape.w, plantLoss) * step(0.4, tint.a);`
		},
		own
	);
}

/** The same trees as seen from the sun. */
export function treeDepth(own: Reach): MeshDepthMaterial {
	const material = new MeshDepthMaterial({ side: DoubleSide });
	material.defines = { PLANT_COARSE: 1 };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, plants, own);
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
