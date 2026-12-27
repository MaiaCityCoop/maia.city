// How leaves are lit: they shine a little, they let light through, and each one on a card leans its
// own way, so a spray glitters instead of lying there as one green sheet. Placing a card is the
// same code in the picture and in the shadow maps.
import { type DataArrayTexture, DoubleSide, MeshDepthMaterial, MeshStandardMaterial } from 'three';
import { DITHER, planted } from '../../plants/shade';
import { shared } from '../../surface';

export const foliage = {
	uSheet: { value: null as DataArrayTexture | null },
	/** 0 near by, 1 where only a share of the cards is drawn, larger. */
	uLoss: { value: 0 },
	uFew: { value: 0.4 },
	/** 1 under crowns in leaf, 0 under bare ones. */
	uLeafy: { value: 1 },
	/** How much of the picture's own light a leaf in full shade keeps. */
	uTime: shared.uTime,
	uWind: shared.uWind
};

const HEAD = /* glsl */ `
attribute vec4 iPlace;
attribute vec4 iLie;
attribute vec4 iFace;
attribute vec4 iLook;
attribute vec4 iTint;
uniform float uTime, uLoss, uFew, uLeafy;
uniform vec2 uWind;
`;

/** Gives plantAt, plantUp and the varyings from a card's own numbers. */
const PLACE = /* glsl */ `
	float cardRank = iLook.z / 255.0, cardLuck = iLook.w / 255.0;
	#ifdef CARD_SHADOW
		float cardLoss = 1.0;
	#else
		float cardLoss = uLoss;
	#endif
	// Cards shrink away one after the other, and those that stay grow to cover the crown.
	float cardShare = mix(1.02, uFew, cardLoss);
	float cardSize = iPlace.w * clamp((cardShare - cardRank) / 0.03 + step(cardRank, uFew), 0.0, 1.0)
		* mix(1.0, 1.45, cardLoss);
	vec3 cardAlong = normalize(iLie.xyz), cardFace = normalize(iFace.xyz);
	vec3 cardSide = normalize(cross(cardAlong, cardFace));
	vec3 plantAt = cardSide * position.x * cardSize + cardAlong * position.y * cardSize;
	{
		// Gusts run through the wood; a loose spray nods on its twig and trembles.
		float speed = min(length(uWind), 16.0);
		vec2 to = uWind / max(length(uWind), 0.01);
		float gust = 0.55 + 0.45 * sin(uTime * 0.7 - dot(iPlace.xz, to) * 0.09 + iPlace.y * 0.05);
		float nod = sin(uTime * (1.3 + cardLuck) + cardLuck * 40.0 + iPlace.x * 0.7);
		float shiver = sin(uTime * (5.0 + 3.0 * cardLuck) + position.x * 5.0 + cardLuck * 90.0);
		float loose = iLie.w * speed * position.y * cardSize;
		plantAt += cardFace * loose * (0.014 * nod * gust + 0.005 * shiver);
		plantAt.xz += to * loose * 0.012 * gust;
		float sway = iLie.w * speed * 0.004 * clamp(iPlace.y + 8.0, 0.0, 14.0);
		plantAt.xz += to * sway * sin(uTime * 0.9 + iPlace.x * 0.35 + iPlace.z * 0.21);
	}
	plantAt += iPlace.xyz;
	if (iFace.w > 0.5) {
		// This one has let go: it sinks from its crown to the ground again and again, each in its own
		// time, rocking, and the wind takes it along.
		float fall = fract(uTime * (0.075 + 0.05 * cardLuck) + cardLuck * 17.0);
		float rock = uTime * (2.1 + cardLuck) + cardLuck * 50.0;
		plantAt.y -= fall * iFace.w * 14.0;
		plantAt.xz += vec2(sin(rock), cos(rock * 0.8)) * 0.35 + uWind * fall * 0.9;
	}
	vec3 plantUp = cardFace;
	vCard = vec3(position.x + 0.5, 1.0 - position.y, iLook.x);
`;

const TEXEL = /* glsl */ `
	vec4 cardTexel = texture(uSheet, vCard, -1.1);
	vec2 cardStep = max(abs(dFdx(vCard.xy)), abs(dFdy(vCard.xy))) * 512.0;
	float cardMip = max(log2(max(max(cardStep.x, cardStep.y), 1e-4)) - 1.1, 0.0);
	// What has fallen is left out; from afar, where a picture holds only averages, a share of it.
	float cardOrder = cardTexel.b;
	float cardLeaf = smoothstep(0.03, 0.05, cardOrder);
	float cardHung = mix(1.0 - smoothstep(vCardTint.a - 0.02, vCardTint.a + 0.02, cardOrder),
		vCardTint.a, smoothstep(1.5, 4.0, cardMip));
	float cardKeep = mix(1.0, vCardTint.a > 0.99 ? 1.0 : cardHung, cardLeaf);
	// Smaller copies of a picture thin out, so the mask is raised again.
	float cardMask = cardTexel.a * cardKeep * (1.0 + cardMip * 0.1);
`;

const CARD_HEAD = /* glsl */ `
uniform mediump sampler2DArray uSheet;
uniform float uLeafy;
varying vec3 vCard;
varying vec4 vCardTint;
varying vec2 vCardLight;
varying vec3 vFacing;
vec3 plantUpward = vec3(0.0, 1.0, 0.0);
vec3 plantLying = vec3(0.0, 1.0, 0.0);
float plantLeaf = 0.0;
float plantLight = 1.0;
float cardShine = 0.46;
float cardGlow = 1.0;
${DITHER}
#define vUpward plantLying`;
/** Which leaf of the picture is seen here, its green, and how it takes the light. */
const CARD_COLOUR = /* glsl */ `
${TEXEL}
// No two sprays carry the same leaves: each has lost others to snails and wind.
float cardHole = step(fract(cardTexel.g * 17.0 + vCardLight.y * 9.0), 0.36) * cardLeaf;
cardMask *= 1.0 - cardHole * (1.0 - smoothstep(1.8, 3.6, cardMip)) * step(vCard.z, 5.5);
vec3 cardFlat = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
// A card seen from its edge would be a green blade.
cardMask *= smoothstep(0.06, 0.24, abs(dot(cardFlat, normalize(vViewPosition))));
// Leaves have an edge; twigs are finer than a pixel and stay a haze.
cardMask = mix(min(cardMask * 1.35, 1.0),
	clamp((cardMask - 0.46) / max(fwidth(cardMask), 0.03) + 0.5, 0.0, 1.0), cardLeaf);
if (cardMask < 0.05) discard;
float cardOwn = cardTexel.g, cardTurn = cardOwn * 43.0;
plantLeaf = cardLeaf;
// Leaves turn their upper side to the light, each a little beside it.
plantUpward = normalize(vFacing + vec3(cos(cardTurn), 0.0, sin(cardTurn)) * 0.55 * cardLeaf
	+ vec3(0.0, 0.35, 0.0));
plantLight = mix(1.0 - (1.0 - vCardLight.x) * 0.35, vCardLight.x, uLeafy);
vec3 green = vCardTint.rgb * vCardTint.rgb * min(0.09 + 3.4 * cardTexel.r * cardTexel.r, 2.1);
green *= vec3(0.9 + 0.28 * fract(cardOwn * 7.0), mix(0.94, 0.86, uLeafy), mix(1.0, 1.7, uLeafy));
// Here and there one turns its wax to the sky.
green += vec3(0.07, 0.078, 0.062) * step(0.84, fract(cardOwn * 29.0)) * vCardLight.x
	* step(vCard.z, 8.5);
// A leaf lets half the sky through that falls on it from above, so where the wood opens
// to the water it glows; deep inside nothing is left to glow.
cardGlow = mix(1.0, mix(2.3, 4.0, smoothstep(0.1, 0.6, vCardLight.x)), uLeafy * uLeafy);
cardGlow = mix(1.0, cardGlow, cardLeaf);
vec3 wood = vec3(0.072, 0.05, 0.03) * (0.4 + cardTexel.r);
diffuseColor = vec4(mix(wood, green, cardLeaf), cardMask);
if (vCard.z > 10.5) diffuseColor.rgb = vCardTint.rgb * vCardTint.rgb;
cardShine = mix(0.8, 0.34 + 0.24 * fract(cardOwn * 13.0), cardLeaf);
plantLying = plantLies(mix(0.25 + 0.3 * uSnow, abs(vFacing.y) * 0.75 + 0.1 * uSnow, cardLeaf));`;

export function foliageMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.46, side: DoubleSide });
	material.alphaToCoverage = true;
	planted(
		material,
		{
			soak: 0.2,
			film: 0.3,
			head: CARD_HEAD,
			colour: CARD_COLOUR,
			rough: 'roughnessFactor = cardShine;'
		},
		'eisbach-leaves',
		{
			head: `${HEAD}
				varying vec3 vCard;
				varying vec4 vCardTint;
				varying vec2 vCardLight;
				varying vec3 vFacing;`,
			place: `${PLACE}
				vCardTint = iTint;
				vCardLight = iLook.yw / 255.0;
				vFacing = plantUp;
				// Looked up from the sunny side of its own spray, or a leaf would shade itself.
				float plantClear = 0.25;`
		}
	);
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, foliage);
		shader.fragmentShader = shader.fragmentShader.replace(
			'vec3 totalDiffuse =',
			'reflectedLight.indirectDiffuse *= cardGlow;\n	reflectedLight.directDiffuse *= 0.5;\n	vec3 totalDiffuse ='
		);
	};
	material.customProgramCacheKey = () => 'eisbach-leaves';
	return material;
}

export function foliageDepth(): MeshDepthMaterial {
	const material = new MeshDepthMaterial({ side: DoubleSide });
	material.defines = { CARD_SHADOW: 1 };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, foliage);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>\n${HEAD}\nvarying vec3 vCard;\nvarying vec4 vCardTint;`
			)
			.replace(
				'#include <begin_vertex>',
				`${PLACE}\n vCardTint = iTint;\n vec3 transformed = plantAt;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				'#include <common>\nuniform mediump sampler2DArray uSheet;\nvarying vec3 vCard;\nvarying vec4 vCardTint;'
			)
			.replace('#include <map_fragment>', `${TEXEL}\n if (cardMask < 0.42) discard;`);
	};
	material.customProgramCacheKey = () => 'eisbach-leaves-depth';
	return material;
}
