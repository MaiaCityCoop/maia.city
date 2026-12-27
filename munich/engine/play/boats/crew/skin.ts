// How people in boats are posed and painted. What skin, hair and cloth look like is the business
// of engine/people; here stands how a corner of a model gets into a boat, and what little sky
// reaches laps and legs down in a hull.
import { BUILD } from '../../../people/build';
import { MARKS } from '../../../people/models/paint';
import { JOINT } from '../../../people/motion/bones';

export const WIDTH = 64;
/** Texels of a row after the bones: the boat's matrix, the colours, the rest. */
export const AT = { boat: 45, colours: 48, more: 50 } as const;

export const HEAD = /* glsl */ `
uniform highp sampler2D uCrew;
${BUILD}
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
varying vec4 vLock;
varying vec3 vLimb;
flat varying int vCode;
vec4 crew(int id, int at) { return texelFetch(uCrew, ivec2(at, id), 0); }
vec3 colourOf(int id, int paint) {
	if (paint == 8) return vec3(0.022);
	if (paint == 9) return vec3(0.42, 0.43, 0.45);
	if (paint == 10) return vec3(0.8);
	if (paint == 11) return vec3(0.05, 0.07, 0.1);
	if (paint == 12) paint = 2;
	if (paint == 13) return vec3(0.6, 0.57, 0.54);
	int c = int(crew(id, ${AT.colours} + paint / 4)[paint % 4]);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
mat3x4 boneOf(int id, int bone) {
	return mat3x4(crew(id, bone * 3), crew(id, bone * 3 + 1), crew(id, bone * 3 + 2));
}
/** Which way a bone's length points. */
vec3 along(mat3x4 m) { return normalize(vec3(m[0].y, m[1].y, m[2].y)); }
`;
export const PLACE = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	int bones = int(b.y);
	int first = bones % 32, second = bones / 32;
	// Seed, how deep in a hull, the build in one number, the head's own share.
	vec4 more = crew(id, ${AT.more});
	Build build = buildOf(abs(more.z));
	vec3 rest = a.xyz, way = unpackNormal(a.w);
	if (first < 2) fitTrunk(build, rest, way);
	else if (first == 5 || first == 8)
		// Hands stay as they are, or they no longer close around the oar.
		rest.x += sign(rest.x) * ${JOINT.upperR[0]} * (build.girth * (1.0 + build.shoulders) - 1.0);
	else if (first > 2 && first < 9) fitArm(build, rest);
	else if (first > 8) fitLeg(build, rest);
	if (first == 2 || second == 2)
	{
		// Everybody aboard has a face of their own, as on the street.
		if (rest.y > 1.3) {
			ownFace(more.x, b.x, blinkOf(more.x, uTime), 0.0, rest, way);
			carriedHead(build.girth, more.x, rest);
		}
		rest = mix(rest, NECK + (rest - NECK) * more.w, smoothstep(1.46, 1.53, rest.y));
	}
	mat3x4 held = boneOf(id, first);
	float bent = 0.0;
	if (b.z > 0.004) {
		mat3x4 other = boneOf(id, second);
		bent = (1.0 - dot(along(held), along(other))) * 4.0 * b.z * (1.0 - b.z);
		held = held * (1.0 - b.z) + other * b.z;
	}
	vec3 inBoat = vec4(rest, 1.0) * held;
	vec3 turned = normalize(vec4(way, 0.0) * held);
	mat3x4 boat = mat3x4(crew(id, ${AT.boat}), crew(id, ${AT.boat + 1}), crew(id, ${AT.boat + 2}));
	placeNow = vec4(inBoat, 1.0) * boat;
	normalNow = vec4(turned, 0.0) * boat;
`;
/** What the paint of engine/people wants to know about a corner; see people/near.ts. */
export const PAINTED = /* glsl */ `
	vPaint = b.x;
	vTint = colourOf(id, int(b.x));
	vRest = a.xyz;
	vSeed = more.x;
	vShade = b.w;
	// Laps, and what lies under the back, get little sky; so do legs down in the hull. The shade
	// of hair says how near its hem is, so that stays.
	bool hairy = vPaint > 0.9 && vPaint < 1.9;
	if (!hairy) vShade *= mix(1.0, smoothstep(-0.25, 0.45, inBoat.y) * 0.65 + 0.35, more.y);
	vUnder = colourOf(id, vPaint < 1.0 ? 1 : vPaint < 2.0 || (vPaint > 12.5 && vPaint < 13.5) ? 0 : 5);
	int code = int(fract(b.x) * ${MARKS}.0 + 0.5);
	vCode = code;
	vLock = lockOf(vPaint, code);
	vLimb = vec3(first > 2 && first < 9 ? 1.0 : first > 8 && first < 15 ? 2.0 : 0.0, bent, more.z > 0.0 ? 1.0 : 0.0);
`;
/** Added to the paint of engine/people, because the rower's own arms are half a metre from the eye:
 * brown from days on the water, creases over the fingers, veins, fine hair on the forearm. */
export const ARMS = /* glsl */ `
	if (vPaint < 0.9 && vLimb.x > 0.5 && vLimb.x < 1.5) {
		float armNear = 1.0 - smoothstep(0.001, 0.004, personPx);
		float hand = smoothstep(0.9, 0.85, vRest.y);
		diffuseColor.rgb *= mix(vec3(0.84, 0.74, 0.66), vec3(0.86, 0.7, 0.63), hand);
		float crease = smoothstep(0.7, 0.95, cityNoise(vec2(vRest.z * 31.0, vRest.y * 350.0 + vRest.x * 190.0)));
		float vein = 1.0 - smoothstep(0.02, 0.1, abs(cityNoise(vec2(vRest.z * 44.0 + vRest.y * 7.0, vRest.y * 11.0)) - 0.5));
		float down = cityNoise(vec2(vRest.z * 620.0 + vRest.y * 90.0, vRest.y * 70.0 + vRest.x * 300.0));
		float blotch = cityNoise(vRest.yz * 47.0 + vRest.xx * 31.0) - 0.5;
		diffuseColor.rgb *= 1.0 - armNear * (0.22 * hand * crease + 0.07 * vein + 0.16 * (1.0 - hand) * smoothstep(0.62, 0.9, down));
		diffuseColor.rgb *= vec3(1.0) + blotch * vec3(0.08, 0.2, 0.2);
		standsOut += armNear * (0.0005 * vein - 0.0006 * hand * crease);
	}
`;
