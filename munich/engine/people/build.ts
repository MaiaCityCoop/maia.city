// The build of a body beyond its height: shoulders, belly and the stoop of age. It travels in one
// number together with the girth, and the shader moves the corners of everybody's clothes by it.
import { hold } from './motion/clips';
import { JOINT } from './motion/bones';

export type Build = {
	/** Breadth of the shoulders: -3 narrow to 4 broad. */
	shoulders: number;
	/** 0 flat to 7 round. */
	belly: number;
	/** 0 upright to 7 bent. */
	stoop: number;
};
export const PLAIN: Build = { shoulders: 0, belly: 0, stoop: 0 };

/** Whole numbers above the girth, which is always less than two. */
export function packed(girth: number, { shoulders, belly, stoop }: Build): number {
	const s = Math.round(Math.min(Math.max(shoulders, -3), 4)) + 3;
	const whole = (v: number) => Math.round(Math.min(Math.max(v, 0), 7));
	return girth + 2 * (s + whole(belly) * 8 + whole(stoop) * 64);
}
/** Without a build nobody is moved: 3 stands for ordinary shoulders. */
export const ORDINARY = packed(1, PLAIN);

const [, HIGH] = JOINT.head;
const SIDE = JOINT.upperR[0];

export const BUILD = /* glsl */ `
struct Build { float girth, shoulders, belly, stoop; };
Build buildOf(float number) {
	int whole = int(number / 2.0);
	return Build(number - 2.0 * float(whole), float(whole % 8 - 3) * 0.032,
		float((whole / 8) % 8) * 0.0125, float((whole / 64) % 8) * 0.016);
}
/** Moves a corner of the standing body, and turns its way out, to fit somebody's build. */
void fitTrunk(Build b, inout vec3 r, inout vec3 n) {
	// The neck and what lies around it grow only half as much as the rest.
	float g = mix(b.girth, mix(1.0, b.girth, 0.4), smoothstep(1.43, 1.5, r.y));
	float wide = b.shoulders * smoothstep(1.16, 1.4, r.y) * (1.0 - smoothstep(1.44, 1.5, r.y));
	float high = (r.y - 1.07) / 0.14;
	float round_ = b.belly * exp(-high * high);
	r.x *= g * (1.0 + wide + round_ * 0.9);
	r.z *= g;
	float side = r.x / 0.13;
	float d = round_ * exp(-side * side) * smoothstep(0.02, -0.06, r.z);
	n = normalize(vec3(n.x - n.z * d * 2.0 * side / 0.13, n.y - n.z * d * 2.0 * high / 0.14, n.z));
	r.z -= d;
}
void fitArm(Build b, inout vec3 r) {
	float side = sign(r.x);
	float thick = mix(1.0, b.girth, 0.8);
	r.x = side * (${SIDE} * b.girth * (1.0 + b.shoulders) + (abs(r.x) - ${SIDE}) * thick);
	r.z *= thick;
}
/**
 * Old backs are bent: the higher a corner of the posed body, the further it leans ahead. And
 * whoever carries something heavy in the left hand leans the other way.
 */
void lean(Build b, int holds, inout vec3 place, inout vec3 n) {
	float t = clamp((place.y - 0.98) / 0.75, 0.0, 1.2);
	place.z -= b.stoop * t * t;
	if (holds / 16 == ${hold('carry') + 1}) place.x += 0.028 * t;
	n = normalize(vec3(n.x, n.y + n.z * 2.0 * b.stoop * t / 0.75, n.z));
}
/**
 * Where somebody looks: at the phone in their hand, or ahead with a glance to the shops now and
 * then. Turns to the right and up, in radians.
 */
vec2 gaze(float seed, float beat, int holds, bool umbrella) {
	if (!umbrella && holds % 16 == ${hold('phone') + 1}) return vec2(-0.06, -0.42);
	float t = beat * 0.11 + seed * 41.0;
	float s = 0.5 * sin(t) + 0.5 * sin(t * 2.3 + 1.0);
	return vec2(sign(s) * 0.62 * smoothstep(0.3, 0.85, abs(s)), 0.07 * sin(t * 1.7) - 0.03);
}
vec3 turnHead(vec3 v, vec2 to) {
	float c = cos(to.y), s = sin(to.y);
	v = vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
	c = cos(to.x);
	s = sin(to.x);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
const vec3 NECK = vec3(0.0, ${HIGH}, 0.012);
`;
