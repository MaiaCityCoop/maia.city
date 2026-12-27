// What people are made of, close up: skin, hair and cloth, painted and shaped by formulas from
// where a point lies on the standing body, so seams and lips stay sharp however near one comes.
import { CLOTH } from './look/cloth.glsl';
import { FACE } from './look/face.glsl';
import { HAIR } from './look/hair.glsl';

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
float gloss = 0.9;
/** 1 where skin lets some light through, and the sky that reaches this point. */
float fleshy = 0.0, skyHere = 1.0;
${HAIR}
${FACE}
${CLOTH}
/** Turns the normal by how \`standsOut\` changes from pixel to pixel, without a texture. */
vec3 shaped(vec3 n) {
	vec3 across = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
	vec3 a = cross(up, n), b = cross(n, across);
	float area = dot(across, a);
	vec3 lean = sign(area) * (dFdx(standsOut) * a + dFdy(standsOut) * b);
	// No fold is steeper than cloth can lie, whatever a pixel at the rim of a body says.
	float most = abs(area) * 0.9;
	lean *= min(1.0, most / max(length(lean), 1e-12));
	return normalize(max(abs(area), 1e-12) * n - lean);
}
`;
export const COLOUR = /* glsl */ `
	vec3 cloth = vTint;
	float personPx = max(length(fwidth(vRest)), 1e-5);
	skyHere = vShade;
	if (vPaint < 0.9) {
		cloth = vRest.y > 1.5 && vLimb.x < 0.5 ? facePaint(vTint, vRest, personPx) : limbPaint(vTint, vRest, personPx);
		fleshy = 1.0;
	} else if (vPaint < 1.9) {
		cloth = vLock.w > 0.5 ? lockPaint(vTint, vRest) : capPaint(vTint, vRest, personPx);
		skyHere = 1.0;
		gloss = 0.44;
	} else if (vPaint < 3.9 || (vPaint > 11.5 && vPaint < 12.5)) cloth = clothPaint(vTint, vRest, personPx);
	else if (vPaint < 4.9) cloth = shoePaint(vTint, vRest);
	else if (vPaint < 7.9) {
		cloth *= 0.88 + 0.24 * cityNoise(vRest.xy * 60.0 + vRest.z * 50.0);
		gloss = 0.62;
	} else if (vPaint > 12.5) {
		cloth = eyePaint(vRest);
		skyHere = 0.8;
	} else gloss = 0.32;
	diffuseColor.rgb = cloth;
`;
export const ROUGH = /* glsl */ `
	roughnessFactor = gloss;
`;
/** After three.js knows the normal. */
export const RELIEF = 'normal = shaped(normal);';
/** After everything has been lit: hollows get less sky, and blood glows where a shadow begins. */
export const LIGHT = /* glsl */ `
	reflectedLight.indirectDiffuse *= skyHere;
	reflectedLight.indirectSpecular *= skyHere * skyHere;
	reflectedLight.directDiffuse *= mix(1.0, skyHere, 0.35);
	if (fleshy > 0.5) {
		float towards = dot(normal, normalize((viewMatrix * vec4(uSun, 0.0)).xyz));
		reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.1, 0.92, 0.85), 1.0 - smoothstep(0.0, 0.35, towards));
	}
`;
