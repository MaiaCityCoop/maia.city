// Trees in the distance: one card each, turned to the viewer, showing the model's own pictures.
import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial } from 'three';
import { tileLayer } from './model';
import { HEIGHTS, SIDES } from './pictures';
import { DITHER, planted, plants } from './shade';

const RAD = Math.PI / 180;

/** The card's corner, the four pictures it mixes, and the card's own axes. */
const CARD = /* glsl */ `
	float plantFar = distance(uEye, iPlace.xyz);
	#ifdef PLANT_SUN
		// The shadow's camera stands where the light is.
		vec3 plantBack = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
		// Trees near the viewer throw the shadow of their own branches instead.
		float plantFade = step(uReach.y, plantFar);
	#else
		vec3 plantBack = normalize(uEye - iPlace.xyz - vec3(0.0, iBox.x, 0.0));
		float plantFade = smoothstep(uReach.z, uReach.w, plantFar);
	#endif
	plantBack.y = min(plantBack.y, 0.995);
	plantBack = normalize(plantBack);
	vec3 plantRight = normalize(cross(vec3(0.0, 1.0, 0.0), plantBack));
	vec3 plantTop = cross(plantBack, plantRight);
	float plantHigh = asin(clamp(plantBack.y, 0.0, 1.0));
	float plantTall = iBox.x * cos(plantHigh) + iBox.y * sin(plantHigh);
	vec3 plantAt = iPlace.xyz + vec3(0.0, iBox.x, 0.0)
		+ plantRight * position.x * iBox.y + plantTop * position.y * plantTall;
	{
		float speed = length(uWind);
		vec2 to = uWind / max(speed, 0.01);
		float gust = 0.55 + 0.3 * sin(uTime * 0.7 - dot(iPlace.xz, to) * 0.045);
		float high = max(plantAt.y - iPlace.y, 0.0) / 15.0;
		plantAt.xz += to * speed * speed * 0.0021 * high * high * gust;
	}
	// A tree that is not drawn as a card shrinks to a point and costs no pixels.
	if (plantFade <= 0.0) plantAt = iPlace.xyz;
	float plantRow = plantHigh < ${(HEIGHTS[1] * RAD).toFixed(4)}
		? clamp((plantHigh - ${(HEIGHTS[0] * RAD).toFixed(4)}) / ${((HEIGHTS[1] - HEIGHTS[0]) * RAD).toFixed(4)}, 0.0, 1.0)
		: 1.0 + clamp((plantHigh - ${(HEIGHTS[1] * RAD).toFixed(4)}) / ${((HEIGHTS[2] - HEIGHTS[1]) * RAD).toFixed(4)}, 0.0, 1.0);
	float plantSide = fract((atan(plantBack.x, plantBack.z) - iPlace.w) / 6.2831853) * ${SIDES}.0;
	vec2 plantCell = vec2(floor(plantSide), min(floor(plantRow), ${HEIGHTS.length - 2}.0));
	// Mostly one picture; the change to the next one is quick, so branches do not show twice.
	vMix = smoothstep(0.25, 0.75, vec2(plantSide, plantRow) - plantCell);
	vec2 plantHome = vec2(mod(iBox.z, uSheet.x), floor(iBox.z / uSheet.x));
	vec2 plantGrid = vec2(${SIDES}.0, ${HEIGHTS.length}.0);
	vec2 plantSpot = position.xy * 0.5 + 0.5;
	vec2 plantNext = vec2(mod(plantCell.x + 1.0, ${SIDES}.0), plantCell.y + 1.0);
	vNear = vec4((plantHome + (plantCell + plantSpot) / plantGrid) / uSheet,
		(plantHome + (plantNext + plantSpot) / plantGrid) / uSheet);
`;

const HEAD = /* glsl */ `
attribute vec4 iPlace;
attribute vec4 iBox;
uniform vec3 uEye;
uniform vec4 uReach;
uniform float uTime;
uniform vec2 uWind, uSheet;
varying vec4 vNear;
varying vec2 vMix;
`;

/** Mixes the four pictures of a sheet around the card's view. */
const MIXED = /* glsl */ `
uniform sampler2D uFar, uFarFace;
varying vec4 vNear;
varying vec2 vMix;
vec4 plantMixed(sampler2D sheet) {
	return mix(
		mix(texture2D(sheet, vNear.xy), texture2D(sheet, vNear.zy), vMix.x),
		mix(texture2D(sheet, vNear.xw), texture2D(sheet, vNear.zw), vMix.x), vMix.y);
}
`;

const FAR_MASK = /* glsl */ `
	vec4 plantTexel = plantMixed(uFar);
	vec2 plantStep = fwidth(vNear.xy) * vec2(textureSize(uFar, 0));
	float plantMip = max(log2(max(max(plantStep.x, plantStep.y), 1e-4)), 0.0);
	float plantMask = plantTexel.a * (1.0 + plantMip * 0.16);
`;

export function farMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.85, side: DoubleSide });
	material.alphaToCoverage = true;
	return planted(
		material,
		{
			soak: 0.22,
			film: 0.62,
			head: /* glsl */ `
				${MIXED}
				uniform float uLeafy;
				uniform mediump sampler2DArray uLeaves;
				varying vec2 vSpot;
				varying vec3 vRight, vBack;
				varying float vFade;
				varying vec3 vHue;
				vec3 plantUpward = vec3(0.0, 1.0, 0.0);
				vec3 plantLying = vec3(0.0, 1.0, 0.0);
				float plantLeaf = 0.0;
				float plantLight = 1.0;
				${DITHER}
				// Snow asks for the direction the surface faces; on a card only the picture knows it.
				#define vUpward plantLying`,
			colour: /* glsl */ `
				${FAR_MASK}
				// The pictures are too small for single leaves; a print of leaves over them brings those
				// back, in the colour and along the edge of the crown.
				float plantPrint = (texture(uLeaves, vec3(vSpot / 1.9, ${tileLayer('hedge').toFixed(1)}), -0.5).r - 0.5) * uLeafy;
				plantMask += plantPrint * 0.7 * smoothstep(0.02, 0.2, plantTexel.a);
				// Crowns in leaf have an edge, bare ones are a haze of twigs.
				plantMask = mix(min(plantTexel.a * 1.2, 1.0),
					clamp((plantMask - 0.4) / max(fwidth(plantMask), 0.05) + 0.5, 0.0, 1.0), smoothstep(0.2, 0.5, uLeafy));
				if (plantMask < 0.05 || plantDither(gl_FragCoord.xy) >= vFade) discard;
				vec2 plantFace = plantMixed(uFarFace).rg * 2.0 - 1.0;
				vec3 plantOut = vec3(plantFace, sqrt(max(1.0 - dot(plantFace, plantFace), 0.02)));
				plantUpward = normalize(vRight * plantOut.x + cross(vBack, vRight) * plantOut.y + vBack * plantOut.z);
				plantLeaf = uLeafy;
				plantLying = plantLies(mix(plantUpward.y * (0.3 + 0.25 * uSnow) + 0.3 * uSnow, plantUpward.y, uLeafy));
				diffuseColor = vec4(plantTexel.rgb * plantTexel.rgb * vHue * vHue * (0.97 + 2.0 * plantPrint), plantMask);`
		},
		'plants-far',
		{
			head: `${HEAD}
				attribute vec3 iHue;
				varying vec3 vRight, vBack, vHue;
				varying vec2 vSpot;
				varying float vFade;`,
			place: `${CARD}
				vec3 plantUp = plantBack;
				vRight = plantRight;
				vBack = plantBack;
				vFade = plantFade;
				vHue = iHue;
				vSpot = position.xy * vec2(iBox.y, plantTall) + iPlace.xz;
				float plantClear = iBox.y;`
		}
	);
}

/** The card as the sun sees it: the crown's own holes let the light through. */
export function farDepth(): MeshDepthMaterial {
	const material = new MeshDepthMaterial({ side: DoubleSide });
	material.defines = { PLANT_SUN: 1 };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, plants);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${HEAD}`)
			.replace('#include <begin_vertex>', `${CARD}\n vec3 transformed = plantAt;`);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${MIXED}`)
			.replace('#include <map_fragment>', `${FAR_MASK}\n if (plantMask < 0.42) discard;`);
	};
	material.customProgramCacheKey = () => 'plants-far-depth';
	return material;
}
