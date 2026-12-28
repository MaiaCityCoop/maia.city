// Trees in the distance: one card each, turned to the viewer, showing the model's own pictures.
import { DoubleSide, type IUniform, MeshDepthMaterial, MeshStandardMaterial } from 'three';
import { CROWN } from './light';
import { tileLayer } from './model';
import { HEIGHTS, SIDES } from './pictures';
import { DITHER, planted, plants, REACH, type Reach } from './shade';

const RAD = Math.PI / 180;

/** How the numbers of a card come to it: iPlace is its foot and turn, iBox half its height, half its
 * width, its model and its luck, iHue its colour. Whoever has forty thousand of them packs them
 * (engine/stream/green/cards.ts): `open` unpacks them first, `end` is said last of all. */
export type Given = {
	key: string;
	head: string;
	open: string;
	end: string;
	uniforms?: Record<string, IUniform>;
};
const PLAIN: Given = {
	...{ key: '', open: '', end: '' },
	head: 'attribute vec4 iPlace, iBox;\nattribute vec3 iHue;'
};

/** The card's corner, the four pictures it mixes, and the card's own axes. */
const CARD = /* glsl */ `
	float plantFar = distance(uEye, iPlace.xyz);
	#ifdef PLANT_SUN
		// The shadow's camera stands where the light is.
		vec3 plantBack = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
		// Trees near the viewer throw the shadow of their own branches instead.
		float plantFade = step(plantReach.y, plantFar);
	#else
		vec3 plantBack = normalize(uEye - iPlace.xyz - vec3(0.0, iBox.x, 0.0));
		float plantFade = smoothstep(plantReach.z, plantReach.w, plantFar);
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
	plantAt.xz += plantLean(iBox.w) * (plantAt.y - iPlace.y);
	// A tree that is not drawn as a card shrinks to a point and costs no pixels.
	if (plantFade <= 0.0) plantAt = iPlace.xyz;
	float plantRow = plantHigh < ${(HEIGHTS[1] * RAD).toFixed(4)}
		? clamp((plantHigh - ${(HEIGHTS[0] * RAD).toFixed(4)}) / ${((HEIGHTS[1] - HEIGHTS[0]) * RAD).toFixed(4)}, 0.0, 1.0)
		: 1.0 + clamp((plantHigh - ${(HEIGHTS[1] * RAD).toFixed(4)}) / ${((HEIGHTS[2] - HEIGHTS[1]) * RAD).toFixed(4)}, 0.0, 1.0);
	float plantOther = plantHand(iBox.w);
	float plantSide = fract((atan(plantBack.x, plantBack.z) - iPlace.w) * plantOther / 6.2831853) * ${SIDES}.0;
	vec2 plantCell = vec2(floor(plantSide), min(floor(plantRow), ${HEIGHTS.length - 2}.0));
	// Mostly one picture; the change to the next one is quick, so branches do not show twice.
	vMix = smoothstep(0.25, 0.75, vec2(plantSide, plantRow) - plantCell);
	vec2 plantHome = vec2(mod(iBox.z, uSheet.x), floor(iBox.z / uSheet.x));
	vec2 plantGrid = vec2(${SIDES}.0, ${HEIGHTS.length}.0);
	vec2 plantSpot = position.xy * vec2(plantOther, 1.0) * 0.5 + 0.5;
	vec2 plantNext = vec2(mod(plantCell.x + 1.0, ${SIDES}.0), plantCell.y + 1.0);
	vNear = vec4((plantHome + (plantCell + plantSpot) / plantGrid) / uSheet,
		(plantHome + (plantNext + plantSpot) / plantGrid) / uSheet);
`;

const HEAD = /* glsl */ `
uniform vec3 uEye;
${REACH}
uniform float uTime;
uniform vec2 uWind, uSheet;
varying vec4 vNear;
varying vec2 vMix;
${CROWN}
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

export function farMaterial(own: Reach, given = PLAIN): MeshStandardMaterial {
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
				uniform vec3 uLamp;
				varying vec2 vSpot, vEgg;
				varying vec3 vRight, vBack, vMiddle;
				varying float vFade, vOther;
				varying vec3 vHue;
				${CROWN}
				float plantSunny = 1.0;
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
				float plantPrint = (texture(uLeaves, vec3(vSpot / 1.4, ${tileLayer('hedge').toFixed(1)}), -0.9).r - 0.5) * uLeafy;
				plantMask += plantPrint * 0.7 * smoothstep(0.02, 0.2, plantTexel.a);
				// Crowns in leaf have an edge, bare ones are a haze of twigs.
				plantMask = mix(min(plantTexel.a * 1.2, 1.0),
					clamp((plantMask - 0.4) / max(fwidth(plantMask), 0.05) + 0.5, 0.0, 1.0), smoothstep(0.2, 0.5, uLeafy));
				if (plantMask < 0.05 || plantSplit(gl_FragCoord.xy) >= vFade) discard;
				vec2 plantFace = (plantMixed(uFarFace).rg * 2.0 - 1.0) * vec2(vOther, 1.0);
				vec3 plantOut = vec3(plantFace, sqrt(max(1.0 - dot(plantFace, plantFace), 0.02)));
				plantUpward = normalize(vRight * plantOut.x + cross(vBack, vRight) * plantOut.y + vBack * plantOut.z);
				// Wood is grey or brown, leaves have a strong colour.
				float plantPale = min(plantTexel.r, plantTexel.b) / max(max(plantTexel.r, plantTexel.g), 1e-3)
					+ 0.25 * step(plantTexel.g, plantTexel.r);
				plantLeaf = uLeafy * (1.0 - smoothstep(0.86, 0.98, plantPale));
				// The picture holds the depth of the crown already; this is what its middle spray gets.
				plantLight = 0.62;
				plantSunny = 0.52 + 0.38 * plantLit(vMiddle + vBack * plantOut.z * vEgg.x * 0.8, vEgg, uLamp, uLeafy);
				plantLying = plantLies(mix(plantUpward.y * (0.3 + 0.25 * uSnow) + 0.3 * uSnow, plantUpward.y, uLeafy));
				diffuseColor = vec4(plantTexel.rgb * plantTexel.rgb * vHue * vHue * (0.97 + 2.0 * plantPrint), plantMask);`
		},
		`plants-far${given.key}`,
		{
			crown: true,
			head: `${HEAD}
				${given.head}
				varying vec3 vRight, vBack, vHue, vMiddle;
				varying vec2 vSpot, vEgg;
				varying float vFade, vOther;`,
			place: `${given.open}
				${CARD}
				vec3 plantUp = plantBack;
				vRight = plantRight;
				vBack = plantBack;
				vFade = plantFade;
				vHue = iHue;
				vOther = plantOther;
				vEgg = vec2(iBox.y, iBox.x * 0.88);
				vMiddle = plantRight * position.x * iBox.y + plantTop * position.y * plantTall
					- vec3(0.0, iBox.x * 0.16, 0.0);
				vSpot = position.xy * vec2(iBox.y, plantTall) + iPlace.xz;
				float plantClear = iBox.y;
				${given.end}`
		},
		{ ...own, ...given.uniforms }
	);
}

/** The card as the sun sees it: the crown's own holes let the light through. */
export function farDepth(own: Reach, given = PLAIN): MeshDepthMaterial {
	const material = new MeshDepthMaterial({ side: DoubleSide });
	material.defines = { PLANT_SUN: 1 };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, plants, own, given.uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${HEAD}\n${given.head}`)
			.replace(
				'#include <begin_vertex>',
				`${given.open}\n${CARD}\n${given.end}\n vec3 transformed = plantAt;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${MIXED}`)
			.replace('#include <map_fragment>', `${FAR_MASK}\n if (plantMask < 0.42) discard;`);
	};
	material.customProgramCacheKey = () => `plants-far-depth${given.key}`;
	return material;
}
