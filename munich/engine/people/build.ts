// The build of a body beyond its height: shoulders, belly and the stoop of age. It travels in one
// number together with the girth, and the shader moves the corners of everybody's clothes by it.
import { OWN_HEAD } from './heads.glsl';
import { isMeasured } from './measured';
import { hold } from './motion/clips';
import { JOINT } from './motion/bones';

export type Build = {
	/** Breadth of the shoulders: -3 narrow to 4 broad. */
	shoulders: number;
	/** 0 flat to 7 round. */
	belly: number;
	/** 0 upright to 7 bent. */
	stoop: number;
	/** Of the measured body only. Breadth of the hips: -3 narrow to 4 broad. */
	hips?: number;
	/** Of the measured body only: how far hanging arms keep off broad hips, 0 to 7. */
	clear?: number;
};
export const PLAIN: Build = { shoulders: 0, belly: 0, stoop: 0 };
/** Added to the whole number: this body puts on weight where measured people do. */
export const MEASURED = 32768;
/** Metres of one step of a belly, of hips and of arms that keep clear; share of one of shoulders. */
const STEP = { belly: 0.0125, hips: 0.0085, clear: 0.007, shoulders: 0.024 } as const;
/** How much broader over all a whole share of the mode `weight` makes somebody. */
export const HEAVIER = 0.045;
/** What people in a street weigh on average, as a share of that mode. */
export const MEAN_WEIGHT = 1.5;

/** Whole numbers above the girth, which is always less than two. */
export function packed(
	girth: number,
	{ shoulders, belly, stoop, hips = 0, clear = 0 }: Build,
	measured = isMeasured()
): number {
	const s = Math.round(Math.min(Math.max(shoulders, -3), 4)) + 3;
	const whole = (v: number) => Math.round(Math.min(Math.max(v, 0), 7));
	const old = s + whole(belly) * 8 + whole(stoop) * 64;
	if (!measured) return girth + 2 * old;
	return girth + 2 * (old + whole(hips + 3) * 512 + whole(clear) * 4096 + MEASURED);
}
/** What the shader reads out of that number, in steps: for tests and whoever counts. */
export function buildFrom(number: number): Required<Build> & { girth: number; measured: boolean } {
	const whole = Math.floor(number / 2);
	const part = (size: number) => Math.floor(whole / size) % 8;
	const measured = whole >= MEASURED;
	return {
		...{ girth: number - 2 * whole, measured, shoulders: part(1) - 3, belly: part(8) },
		...{ stoop: part(64), hips: measured ? part(512) - 3 : 0, clear: part(4096) }
	};
}
/** Without a build nobody is moved: 3 stands for ordinary shoulders. */
export const ORDINARY = packed(1, PLAIN, false);

const [, HIGH] = JOINT.head;
const SIDE = JOINT.upperR[0];
const LEG = JOINT.footR[0];

export const BUILD = /* glsl */ `
struct Build { float girth, shoulders, belly, stoop, hips, clear, weight; bool measured; };
Build buildOf(float number) {
	int whole = int(number / 2.0);
	float girth = number - 2.0 * float(whole);
	bool real = whole >= ${MEASURED};
	return Build(girth, float(whole % 8 - 3) * ${STEP.shoulders}, float((whole / 8) % 8) * ${STEP.belly},
		float((whole / 64) % 8) * 0.016, real ? float((whole / 512) % 8 - 3) * ${STEP.hips} : 0.0,
		float((whole / 4096) % 8) * ${STEP.clear}, (girth - 1.0) / ${HEAVIER}, real);
}
/**
 * The measured body: where it grows with its weight, metres by height and direction, read off the
 * modes of assets/people.bin. Least at the shoulders and up the back, most at waist and hips; a
 * belly hangs ahead, hips go to the side.
 */
void fitMeasured(Build b, inout vec3 r, inout vec3 n) {
	vec2 off = r.xz - vec2(0.0, 0.008);
	float far = max(length(off), 1e-4);
	vec2 out_ = off / far;
	float side = out_.x * out_.x, ahead = max(-out_.y, 0.0), behind = max(out_.y, 0.0);
	float low = smoothstep(1.4, 1.1, r.y), free = smoothstep(0.0, 0.07, far) * smoothstep(1.55, 1.46, r.y);
	float grows = b.weight * (side * mix(0.002, 0.0135, low) + ahead * ahead * mix(0.007, 0.011, low)
		+ behind * behind * mix(0.0025, 0.0075, low));
	// Cloth falls from the fullest place of a belly and does not follow it back in.
	float high = (r.y - 1.045) / (r.y > 1.045 ? 0.12 : 0.17);
	float bell = b.belly * exp(-high * high) * ahead * sqrt(ahead);
	float hips = b.hips * side * smoothstep(1.2, 0.96, r.y);
	r.xz += out_ * (grows + bell + hips) * free;
	r.x *= 1.0 + b.shoulders * smoothstep(1.16, 1.4, r.y) * smoothstep(1.52, 1.44, r.y);
	n = normalize(vec3(n.x, n.y + length(n.xz) * 2.0 * high / (r.y > 1.045 ? 0.12 : 0.17) * bell * free, n.z));
}
/** Moves a corner of the standing body, and turns its way out, to fit somebody's build. */
void fitTrunk(Build b, inout vec3 r, inout vec3 n) {
	if (b.measured) {
		fitMeasured(b, r, n);
		return;
	}
	// The neck and what lies around it grow only half as much as the rest.
	float g = mix(b.girth, mix(1.0, b.girth, 0.4), smoothstep(1.43, 1.5, r.y));
	// The head not at all, or its skin would come through the hair.
	g = mix(g, 1.0, smoothstep(1.51, 1.57, r.y));
	float wide = b.shoulders * smoothstep(1.16, 1.4, r.y) * (1.0 - smoothstep(1.44, 1.5, r.y));
	float high = (r.y - 1.07) / 0.14;
	float round_ = b.belly * exp(-high * high);
	r.x *= g * (1.0 + wide + round_ * 0.45);
	r.z *= g;
	float side = r.x / 0.13;
	float d = round_ * exp(-side * side) * smoothstep(0.02, -0.06, r.z);
	n = normalize(vec3(n.x - n.z * d * 2.0 * side / 0.13, n.y - n.z * d * 2.0 * high / 0.14, n.z));
	r.z -= d;
}
void fitArm(Build b, inout vec3 r) {
	float side = sign(r.x);
	float thick = mix(1.0, b.girth, 0.8), base = ${SIDE} * b.girth * (1.0 + b.shoulders);
	if (b.measured) {
		// Upper arms put on three times what forearms do, and the bones of a shoulder nothing.
		float up = smoothstep(1.2, 1.41, r.y);
		thick += b.weight * (0.05 * smoothstep(1.13, 1.24, r.y) * smoothstep(1.42, 1.31, r.y) - 0.026 * up);
		base = mix(base, ${SIDE} * (1.0 + b.shoulders) + 0.002 * b.weight, up);
	}
	r.x = side * (base + (abs(r.x) - ${SIDE}) * thick);
	r.z *= thick;
}
/** Legs: each about its own middle, thighs much and shins hardly; broad hips set them apart. */
void fitLeg(Build b, inout vec3 r) {
	if (!b.measured) {
		r.xz *= b.girth;
		return;
	}
	float side = sign(r.x);
	// Above the crotch trousers grow just as the shirt over them does.
	vec3 trunk = r, way = vec3(0.0, 1.0, 0.0);
	fitMeasured(b, trunk, way);
	vec2 off = vec2(abs(r.x) - ${LEG}, r.z - 0.004);
	float far = max(length(off), 1e-4);
	float grows = b.weight * mix(0.0008, 0.0095, smoothstep(0.1, 0.8, r.y)) * smoothstep(0.0, 0.04, far);
	// Between the thighs there is no room to grow.
	off += off / far * grows * (off.x < 0.0 ? 1.0 - 0.6 * smoothstep(0.5, 0.75, r.y) * -off.x / far : 1.0);
	vec3 leg = vec3(side * (${LEG} + off.x + b.hips * smoothstep(0.5, 0.86, r.y)), r.y, 0.004 + off.y);
	r = mix(leg, trunk, smoothstep(0.68, 0.84, r.y));
}
/** An arm that hangs keeps off broad hips; one that is raised (\`hangs\` 0) goes where it was put. */
void hangClear(Build b, float hangs, inout vec3 r) {
	r.x += sign(r.x) * b.clear * hangs * smoothstep(1.42, 1.0, r.y);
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
${OWN_HEAD}`;
