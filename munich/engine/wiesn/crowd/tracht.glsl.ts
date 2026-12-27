// Sews what the fair wears point by point, so that no edge follows the corners of a model: bodice
// with its lacing, apron and pleats, checks no wider than a thumb, braces, knitted socks.
import type { MeshStandardMaterial } from 'three';
import { also } from '../../lake/seehaus/skins';
import { SCENES } from '../../people/crowd';
import { PEOPLE_ROW, PER_PERSON } from '../../people/people-glsl';

/** Marks of cloth that is painted here; the city's own end at 13. */
export const TRACHT = { dirndl: 14, shirt: 15, sleeve: 16, leg: 17 } as const;

const HEAD = /* glsl */ `
uniform highp sampler2D uPeople;
flat varying int vWho;
flat varying float vOff;
varying float vPaint;
float paintHere;
varying vec3 vTint;
vec3 tintHere;
varying float vSeed;
float seedHere;
/** One of the eight colours somebody wears. */
vec3 wornColour(int paint) {
	vec4 four = texelFetch(uPeople, ivec2((vWho % ${PEOPLE_ROW}) * ${PER_PERSON} + 3 + paint / 4, vWho / ${PEOPLE_ROW}), 0);
	int c = int(four[paint % 4]);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
/** Two dyes crossing on white: light, half and full, blending into one colour far away. */
vec3 gingham(vec3 dye, vec2 q, float px) {
	float wide = fract(seedHere * 5.3) < 0.6 ? 0.021 : 0.036;
	q /= wide;
	float soft = clamp(px / wide, 0.02, 0.24);
	vec2 dyed = smoothstep(-soft, soft, abs(fract(q) - 0.5) - 0.25);
	dyed = mix(dyed, vec2(0.5), smoothstep(0.35, 0.9, px / wide));
	return mix(vec3(0.66, 0.64, 0.59), dye, 0.08 + 0.42 * (dyed.x + dyed.y));
}
void dirndl(vec3 r, float x, float px) {
	bool ahead = r.z < 0.0;
	float neck = ahead ? 1.345 + 1.1 * max(x - 0.05, 0.0) : 1.44;
	if (r.y > neck && ahead && x < 0.075) {
		paintHere = 0.0;
		tintHere = wornColour(0);
	} else if (r.y > neck || x > (ahead ? 0.135 : 0.158) + (ahead ? 1.2 * max(1.34 - r.y, 0.0) : 4.0 * max(1.37 - r.y, 0.0))) {
		// The bodice goes up to the arm at the back; only a hand's breadth of blouse shows before it.
		paintHere = 5.0;
		tintHere = wornColour(5) * (0.86 + 0.14 * sin(r.x * 210.0) * smoothstep(0.012, 0.004, px));
	} else if (r.y > 1.05) {
		// Silver hooks and a cord that runs to and fro between them.
		float run = abs(fract(r.y * 19.0) - 0.5) * 2.0 - 0.5;
		float cord = ahead && r.y > 1.1 ? 1.0 - smoothstep(0.0025, 0.0035 + px, abs(r.x - run * 0.06)) : 0.0;
		tintHere = mix(tintHere, vec3(0.52, 0.5, 0.45), 0.85 * cord);
		tintHere = mix(tintHere, wornColour(7), (1.0 - smoothstep(0.005, 0.007 + px, abs(r.y - neck + 0.006))) * step(x, 0.115));
	} else {
		float around = atan(r.x, -r.z);
		float edge = 0.09 + (1.05 - r.y) * 0.17 - x;
		bool bow = ahead && r.y > 0.84 && abs(r.x - 0.085 - 0.1 * (1.02 - r.y)) < 0.012 + 0.03 * (1.02 - r.y);
		if ((ahead && edge > 0.0) || r.y > 1.022 || bow) {
			tintHere = wornColour(7) * (0.96 + 0.07 * step(0.8, fract(r.x * 52.0)) * smoothstep(0.012, 0.004, px));
			tintHere *= 1.0 - 0.3 * smoothstep(0.012, 0.0, abs(edge)) * step(r.y, 1.02);
		} else tintHere = wornColour(3) * (0.84 + 0.2 * sin(around * 30.0) * smoothstep(0.03, 0.01, px));
	}
}
/** Whoever comes too near dissolves: a head that fills the picture shows nobody a fair. */
void yield_() {
	if (vOff > 3.7) return;
	float grain = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
	if (grain >= smoothstep(3.3, 3.36, vOff)) discard;
}
void sew() {
	paintHere = vPaint;
	tintHere = vTint;
	seedHere = vSeed;
	if (vPaint < 13.5) return;
	vec3 r = vRest;
	float x = abs(r.x), px = max(length(fwidth(r)), 1e-5);
	paintHere = 2.0;
	if (vPaint < ${TRACHT.dirndl}.5) {
		dirndl(r, x, px);
		seedHere = 0.0584;
	} else if (vPaint < ${TRACHT.shirt}.5) {
		bool brace = (r.y > 0.98 && abs(x - 0.09) < 0.019) || (r.z < 0.0 && abs(r.y - 1.232) < 0.024 && x < 0.09);
		if (brace) {
			paintHere = 6.0;
			tintHere = wornColour(3) * (1.0 + 0.5 * step(0.8, fract(r.y * 90.0)) * step(abs(abs(x - 0.09) - 0.013), 0.002));
		} else tintHere = gingham(tintHere, vec2(atan(r.x, -r.z) * 0.155, r.y), px);
		seedHere = 0.0365;
	} else if (vPaint < ${TRACHT.sleeve}.5) {
		// Round the arm and down it, both in metres, or the checks smear into bars at its sides.
		float down = clamp(1.43 - r.y, 0.0, 0.6);
		vec2 off = vec2(x - 0.183 - down * 0.022, r.z - 0.013 + 0.05 * max(1.12 - r.y, 0.0));
		float round_ = max(length(off), 0.02);
		tintHere = gingham(tintHere, vec2(atan(off.x, -off.y) * 0.052, r.y), max(length(fwidth(r)), length(fwidth(off)) * 0.052 / round_));
		seedHere = 0.0584;
	} else if (r.y < 0.435 && r.y > 0.07) {
		paintHere = 6.0;
		tintHere = wornColour(6) * (0.86 + 0.2 * step(0.4, fract(atan(r.z, x - 0.09) * 5.0)) * smoothstep(0.012, 0.004, px));
		tintHere *= 1.0 - 0.25 * smoothstep(0.4, 0.405, r.y);
	} else if (r.y > 0.6) {
		// What of the leg lies under the breeches is leather too, wherever it comes out of them.
		paintHere = 3.0;
		tintHere = wornColour(3);
	} else {
		paintHere = 0.0;
		tintHere = wornColour(0);
	}
}
`;

/** Nobody is bare at the hips or the belly: a body that comes through its clothes there, because the
 * hem of a shirt has gone up or a hip pushes, has the colour of what should cover it. */
const CLOSED = /* glsl */ `
	// An arm is 1, but never quite: the way from corner to corner leaves its last digits open.
	if (vPaint < 0.9 && abs(vLimb.x - 1.0) > 0.5 && vRest.y > 0.72 && vRest.y < 1.27) {
		paintHere = vRest.y < 0.98 ? 3.0 : 2.0;
		tintHere = wornColour(vRest.y < 0.98 ? 3 : 2);
	}
`;

/** Teaches the city's material for people near by to read the marks above. */
export function inTracht(m: MeshStandardMaterial): MeshStandardMaterial {
	return also(m, 'tracht', (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace(
				'flat varying int vCode;',
				'flat varying int vCode;\nflat varying int vWho;\nflat varying float vOff;'
			)
			.replace(
				'vTint = paintOf(id, int(b.x));',
				`vWho = id;\n	vOff = row(id, 2).z == ${SCENES.indexOf('table')}.0 ? 9.0 : distance(p.at.xz, cameraPosition.xz);\n	vTint = paintOf(id, int(b.x) > 16 ? 0 : int(b.x) > 13 ? 2 : int(b.x));`
			);
		let own = shader.fragmentShader
			.replace('varying float vPaint;', '')
			.replace('varying vec3 vTint;', '')
			.replace('varying float vSeed;', '');
		for (const [from, to] of [
			['vPaint', 'paintHere'],
			['vTint', 'tintHere'],
			['vSeed', 'seedHere']
		] as const)
			own = own.replaceAll(new RegExp(`\\b${from}\\b`, 'g'), to);
		// The city's code begins with where a point lies on the standing body; the rest follows it.
		shader.fragmentShader = own
			.replace('varying vec3 vRest;', `varying vec3 vRest;\n${HEAD}`)
			.replace('vec3 cloth = tintHere;', `yield_();\n	sew();\n${CLOSED}	vec3 cloth = tintHere;`);
	});
}
