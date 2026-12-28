// What people are made of, close up: skin, hair and cloth, painted and shaped by formulas from
// where a point lies on the standing body, so seams and lips stay sharp however near one comes.
import { BALD } from './look/bald.glsl';
import { BEARD, BEARD_LIGHT } from './look/beard.glsl';
import { CHIN, CHIN_LIGHT } from './look/chin.glsl';
import { CLOTH } from './look/cloth.glsl';
import { FACE } from './look/face.glsl';
import { FLESH, FLESH_LIGHT } from './look/flesh.glsl';
import { HAIR, HAIR_LIGHT } from './look/hair.glsl';
import { HATS } from './look/hats.glsl';
import { KNITTED, PRINTED } from './models/paint';

export const SKIN = /* glsl */ `
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
/** Of a ribbon of hair: across, along, its number, and whether it is one. */
varying vec4 vLock;
/** 0 trunk, 1 arm, 2 leg; how far the joint here is bent; whether the top is a shirt or a dress. */
varying vec3 vLimb;
flat varying int vCode;
/** Metres the surface stands out here: strands and folds, filled while the colour is found. */
float standsOut = 0.0;
/** What folds add to it from this pixel to the next, across and up. */
vec2 foldLean = vec2(0.0);
float gloss = 0.9;
/** 1 where skin lets some light through, and the sky that reaches this point. */
float fleshy = 0.0, skyHere = 1.0;
/** How much of its shade a surface knows already, so that the camera's look at what is near, which
 * takes thin hair for a wall, does not count it a second time. */
float known = 0.0;
/** 1 on cloth: rough, with a fringe of fibres that catches light along its rim. */
float clothy = 0.0;
${HAIR}
${FLESH}
${BEARD}
${BALD}
${FACE}
${CLOTH}
${HATS}
${CHIN}
/** Turns the normal by how \`standsOut\` changes from pixel to pixel, without a texture. */
vec3 shaped(vec3 n) {
	// A strip of hair is lit from outside, whichever side of it one sees.
	if (hairy > 0.5 && isTuft() && !gl_FrontFacing) n = -n;
	vec3 across = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
	vec3 a = cross(up, n), b = cross(n, across);
	float area = dot(across, a);
	vec3 lean = sign(area) * ((dFdx(standsOut) + foldLean.x) * a + (dFdy(standsOut) + foldLean.y) * b);
	// No fold is steeper than cloth can lie, whatever a pixel at the rim of a body says.
	float most = abs(area) * 0.9;
	lean *= min(1.0, most / max(length(lean), 1e-12));
	return normalize(max(abs(area), 1e-12) * n - lean);
}
`;
export const COLOUR = /* glsl */ `
	vec3 cloth = vTint;
	float personPx = max(length(fwidth(vRest)), 1e-5);
	// Light finds its way under arms and chins too.
	skyHere = 0.42 + 0.58 * vShade;
	if (vPaint < 0.9) {
		cloth = vRest.y > 1.5 && vLimb.x < 0.5 ? facePaint(vTint, vRest, personPx) : limbPaint(vTint, vRest, personPx);
		if (vRest.y > 1.36 && vLimb.x < 0.5) underChin(false);
		diffuseColor.a = covered;
	} else if (vPaint < 1.9985) {
		skyHere = 1.0;
		vec3 own = isBeard() ? beardHair(vTint, vRest) : pepper(vTint, vRest, personPx);
		faced = abs(dot(normalize(vNormal), normalize(vViewPosition)));
		cloth = isTuft() ? lockPaint(own, vRest, personPx) : capPaint(vTint, vRest, personPx);
		diffuseColor.a = covered;
		known = gl_FrontFacing ? 0.5 : 0.85;
		gloss = 0.6;
	} else if (vPaint < 3.9 || (vPaint > 11.5 && vPaint < 12.5)) {
		cloth = clothPaint(vTint, vRest, personPx);
		if (vRest.y > 1.36) underChin(true);
	} else if (vPaint < 4.9) cloth = shoePaint(vTint, vRest);
	else if (vPaint > 6.9 && vPaint < 7.9 && vCode > ${PRINTED}) cloth = hatPaint(vTint, vRest, personPx);
	else if (vPaint < 7.9) {
		cloth *= 0.88 + 0.24 * cityNoise(vRest.xy * 60.0 + vRest.z * 50.0);
		if (vCode == ${PRINTED}) cloth = bagPrint(cloth, vRest);
		if (vCode == ${KNITTED} && vRest.y > 1.6) {
			// Knitted ribs run up to the crown, deeper in the turned-up brim.
			float rib = abs(sin(atan(vRest.x, vRest.z - 0.01) * 30.0));
			float seen = 1.0 - smoothstep(0.003, 0.009, personPx);
			standsOut = rib * 0.002 * seen;
			cloth *= mix(1.0, 0.72 + 0.36 * rib, seen) * (1.0 - 0.25 * smoothstep(0.006, 0.0, abs(vRest.y - 1.735)));
		}
		gloss = 0.62;
	} else if (vPaint > 12.5) {
		cloth = eyePaint(vRest);
		skyHere = 0.8;
		known = 0.6;
	} else gloss = mix(0.32, 0.8, smoothstep(0.0012, 0.0035, personPx)); // Far off, thin rims do not glint.
	diffuseColor.rgb = cloth;
`;
export const ROUGH = /* glsl */ `
	roughnessFactor = gloss;
`;
/** After three.js knows the normal. */
export const RELIEF = 'normal = shaped(normal);';
/** How much more light the darkest things send back, and how light one is that needs no more. */
export const DARK = { most: 2.1, from: 0.02, to: 0.12 };
/**
 * Fibres stand off dark cloth and catch the light of the whole street, and dark skin and hair have
 * a sheen: none of them is a hole in a picture, not even in the shade.
 */
export const SHEEN = /* glsl */ `
	reflectedLight.indirectDiffuse *= 1.0 + ${DARK.most.toFixed(2)} * (1.0 - smoothstep(${DARK.from.toFixed(3)},
		${DARK.to.toFixed(3)}, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))));
`;
/** After everything has been lit: hollows get less sky, and blood glows where a shadow begins. */
export const LIGHT = /* glsl */ `
	// The paving throws light back up at whoever stands on it.
	vec3 upHere = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
	reflectedLight.indirectDiffuse *= skyHere * (1.26 - 0.26 * dot(normal, upHere));
	${SHEEN}
	reflectedLight.indirectSpecular *= skyHere * skyHere;
	reflectedLight.directDiffuse *= mix(1.0, skyHere, 0.35);
${FLESH_LIGHT}
${CHIN_LIGHT}
${HAIR_LIGHT}
${BEARD_LIGHT}
	known = max(known, max(0.45 * fleshy, 0.4 * clothy));
	reflectedLight.directDiffuse += known * reflectedLight.indirectDiffuse;
	reflectedLight.indirectDiffuse *= 1.0 - known;
`;
